"""Watermark-based run tracking (spec §5 constraint 2).

Scheduled Actions are best-effort, so every ingest fetches "everything updated
since the last successful watermark recorded in the database", never a fixed
window. A missed run self-heals on the next one."""

from datetime import datetime, timedelta, timezone


def get_watermark(cur, source: str, default_days: int = 30) -> datetime:
    cur.execute(
        """
        select max(last_successful_watermark) as wm
        from ingest_run where source = %s and status = 'success'
        """,
        (source,),
    )
    row = cur.fetchone()
    if row and row["wm"]:
        return row["wm"]
    return datetime.now(timezone.utc) - timedelta(days=default_days)


def start_run(cur, source: str) -> str:
    cur.execute(
        "insert into ingest_run (source) values (%s) returning id", (source,)
    )
    return cur.fetchone()["id"]


def finish_run(cur, run_id: str, status: str, seen: int, written: int,
               watermark: datetime | None = None, error: str | None = None):
    cur.execute(
        """
        update ingest_run
           set finished_at = now(), status = %s, records_seen = %s,
               records_written = %s, last_successful_watermark = %s, error = %s
         where id = %s
        """,
        (status, seen, written, watermark, error, run_id),
    )
