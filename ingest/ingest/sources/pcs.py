"""Public Contracts Scotland OCDS API — ingestion priority 4 (spec §7).
Scottish below-threshold work never reaches FTS. Endpoint per
docs/source-register.md; verify during the phase-1 spike."""

import os
from collections.abc import Iterator
from datetime import datetime

from ..common.adapter import run_ocds_source
from ..common.http import get_json

BASE = os.environ.get(
    "PCS_BASE_URL",
    "https://api.publiccontractsscotland.gov.uk/v1/Notices",
)


def fetch(since: datetime) -> Iterator[dict]:
    params = {
        "dateFrom": since.strftime("%Y-%m-%d"),
        "outputType": "0",  # OCDS release packages
        "noticeType": "0",
    }
    url = BASE
    while url:
        package = get_json(url, params)
        yield from package.get("releases", []) or []
        url = (package.get("links") or {}).get("next")
        params = None


def run() -> None:
    run_ocds_source("pcs", fetch, default_days=7)
