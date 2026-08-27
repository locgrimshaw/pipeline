"""Contracts Finder OCDS harvester — ingestion priority 2 (spec §7).

Backfill of ~10 years of award history, run once via manual dispatch and then
dormant. Walks month-sized publishedFrom/publishedTo windows so a single run
failure loses at most one month, and the run can be resumed by date range."""

import os
from collections.abc import Iterator
from datetime import datetime, timezone

from dateutil.relativedelta import relativedelta

from ..common.adapter import run_ocds_source
from ..common.http import get_json

BASE = os.environ.get(
    "CF_BASE_URL",
    "https://www.contractsfinder.service.gov.uk/Published/Notices/OCDS/Search",
)


def _fetch_window(start: datetime, end: datetime) -> Iterator[dict]:
    url = BASE
    params = {
        "publishedFrom": start.strftime("%Y-%m-%dT%H:%M:%S"),
        "publishedTo": end.strftime("%Y-%m-%dT%H:%M:%S"),
        "size": 100,
    }
    while url:
        package = get_json(url, params)
        for result in package.get("results", []) or []:
            yield from result.get("releases", []) or []
        url = ((package.get("links") or {}).get("next")
               or package.get("nextCursor"))
        params = None


def fetch_since(since: datetime) -> Iterator[dict]:
    cursor = since
    now = datetime.now(timezone.utc)
    while cursor < now:
        window_end = min(cursor + relativedelta(months=1), now)
        yield from _fetch_window(cursor, window_end)
        cursor = window_end


def run(from_date: str | None = None) -> None:
    """from_date (YYYY-MM-DD) overrides the watermark for explicit backfills,
    e.g. `python -m ingest cf-backfill --from 2016-01-01`."""
    if from_date:
        start = datetime.strptime(from_date, "%Y-%m-%d").replace(tzinfo=timezone.utc)
        run_ocds_source("contracts_finder", lambda _since: fetch_since(start))
    else:
        run_ocds_source("contracts_finder", fetch_since, default_days=90)
