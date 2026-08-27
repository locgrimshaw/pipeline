"""planning.data.gov.uk — ingestion priority 8 (spec §7). Data-centre and
major-scheme leading indicator. Not OCDS: uses the platform's entity API, so
this adapter writes planning_application directly rather than going through
the OCDS parser."""

import os
import traceback
from datetime import datetime, timezone

from ..common import watermark as wm
from ..common.db import connect
from ..common.http import get_json
from ..common.sectors import classify

BASE = os.environ.get("PLANNING_BASE_URL", "https://www.planning.data.gov.uk")
DATASET = os.environ.get("PLANNING_DATASET", "planning-application")
PAGE_SIZE = 500

SOURCE = "planning"


def _entities(since: datetime):
    offset = 0
    while True:
        page = get_json(f"{BASE}/entity.json", {
            "dataset": DATASET,
            "limit": PAGE_SIZE,
            "offset": offset,
            "entry_date_match": "since",
            "entry_date": since.strftime("%Y-%m-%d"),
        })
        entities = page.get("entities", []) or []
        if not entities:
            return
        yield from entities
        if len(entities) < PAGE_SIZE:
            return
        offset += PAGE_SIZE


def run() -> None:
    started = datetime.now(timezone.utc)
    with connect() as conn, conn.cursor() as cur:
        since = wm.get_watermark(cur, SOURCE, default_days=30)
        run_id = wm.start_run(cur, SOURCE)
        conn.commit()

        seen = written = 0
        try:
            for ent in _entities(since):
                seen += 1
                reference = str(ent.get("reference") or ent.get("entity") or "")
                lpa = str(ent.get("organisation-entity")
                          or ent.get("organisation") or "unknown")
                if not reference:
                    continue
                description = ent.get("description") or ent.get("name")
                sectors, _ = classify(None, description, [])
                point = ent.get("point")  # WKT "POINT(lon lat)"
                cur.execute(
                    """
                    insert into planning_application
                      (uas_reference, lpa, description, decision, decision_date,
                       geom, use_class, flagged_sector, updated_at)
                    values (%s, %s, %s, %s, %s,
                            case when %s is not null
                                 then extensions.st_geomfromtext(%s, 4326) end,
                            %s, %s, now())
                    on conflict (uas_reference, lpa) do update set
                      description = excluded.description,
                      decision = excluded.decision,
                      decision_date = excluded.decision_date,
                      geom = coalesce(excluded.geom, planning_application.geom),
                      use_class = excluded.use_class,
                      flagged_sector = excluded.flagged_sector,
                      updated_at = now()
                    """,
                    (reference, lpa, description,
                     ent.get("planning-decision"), ent.get("decision-date"),
                     point, point, ent.get("use-class"), sectors),
                )
                written += 1
                if seen % 200 == 0:
                    conn.commit()
            conn.commit()
            wm.finish_run(cur, run_id, "success", seen, written, started)
            conn.commit()
            print(f"[{SOURCE}] success: {seen} seen, {written} written")
        except Exception:
            conn.rollback()
            wm.finish_run(cur, run_id, "failure", seen, written, None,
                          traceback.format_exc()[-4000:])
            conn.commit()
            raise
