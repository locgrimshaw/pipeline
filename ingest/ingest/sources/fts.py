"""Find a Tender OCDS API — ingestion priority 1 (spec §7).

Live notices, s.93 pipeline notices and preliminary market engagement arrive
on one feed. Endpoint per docs/source-register.md; verify against the live API
during the phase-1 spike."""

import os
from collections.abc import Iterator
from datetime import datetime

from ..common.adapter import run_ocds_source
from ..common.http import get_json

BASE = os.environ.get(
    "FTS_BASE_URL",
    "https://www.find-tender.service.gov.uk/api/1.0/ocdsReleasePackages",
)


def fetch(since: datetime) -> Iterator[dict]:
    params = {"updatedFrom": since.strftime("%Y-%m-%dT%H:%M:%S"), "limit": 100}
    url, page_params = BASE, params
    while url:
        package = get_json(url, page_params)
        yield from package.get("releases", []) or []
        next_url = (package.get("links") or {}).get("next")
        url, page_params = next_url, None  # next link carries its own cursor


def run() -> None:
    run_ocds_source("fts", fetch, default_days=30)
