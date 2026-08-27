"""Shared adapter runner: every OCDS source is a generator of releases plus a
source name. The runner owns watermarking, run bookkeeping and error capture,
so a source module only knows how to page its own API."""

import traceback
from collections.abc import Callable, Iterator
from datetime import datetime, timezone

from . import watermark as wm
from .db import connect
from .ocds import upsert_release

# fetch(since) -> iterator of OCDS release dicts
FetchFn = Callable[[datetime], Iterator[dict]]


def run_ocds_source(source: str, fetch: FetchFn, default_days: int = 30) -> None:
    started = datetime.now(timezone.utc)
    with connect() as conn, conn.cursor() as cur:
        since = wm.get_watermark(cur, source, default_days)
        run_id = wm.start_run(cur, source)
        conn.commit()

        seen = written = 0
        try:
            for release in fetch(since):
                seen += 1
                if upsert_release(cur, source, release):
                    written += 1
                if seen % 200 == 0:
                    conn.commit()
            conn.commit()
            # Watermark is the run start, not "now": anything updated while we
            # were fetching is re-fetched next run. Overlap is safe (idempotent).
            wm.finish_run(cur, run_id, "success", seen, written, started)
            conn.commit()
            print(f"[{source}] success: {seen} seen, {written} written, "
                  f"window since {since.isoformat()}")
        except Exception:
            conn.rollback()
            wm.finish_run(cur, run_id, "failure", seen, written, None,
                          traceback.format_exc()[-4000:])
            conn.commit()
            raise
