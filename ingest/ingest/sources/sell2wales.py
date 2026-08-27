"""Sell2Wales OCDS API — ingestion priority 9 (spec §7). Cheap, clean,
completes GB. Same shape as PCS (both run on the same platform)."""

import os
from collections.abc import Iterator
from datetime import datetime

from ..common.adapter import run_ocds_source
from ..common.http import get_json

BASE = os.environ.get(
    "S2W_BASE_URL",
    "https://api.sell2wales.gov.wales/v1/Notices",
)


def fetch(since: datetime) -> Iterator[dict]:
    params = {
        "dateFrom": since.strftime("%Y-%m-%d"),
        "outputType": "0",
        "noticeType": "0",
    }
    url = BASE
    while url:
        package = get_json(url, params)
        yield from package.get("releases", []) or []
        url = (package.get("links") or {}).get("next")
        params = None


def run() -> None:
    run_ocds_source("sell2wales", fetch, default_days=7)
