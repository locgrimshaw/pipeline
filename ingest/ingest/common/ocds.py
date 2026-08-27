"""OCDS release parsing shared by FTS, Contracts Finder, PCS and Sell2Wales.

Raw payloads are stored verbatim in raw_release; this module derives the
canonical rows. Everything here must stay re-derivable from raw_release."""

from datetime import datetime

from dateutil import parser as dtparse

from .db import upsert_organisation
from .sectors import classify


def _dt(value) -> datetime | None:
    if not value:
        return None
    try:
        return dtparse.isoparse(value)
    except (ValueError, TypeError):
        return None


def _num(value):
    try:
        return float(value) if value is not None else None
    except (TypeError, ValueError):
        return None


def _cpvs(tender: dict) -> list[str]:
    codes = []
    for item in tender.get("items", []) or []:
        cls = item.get("classification") or {}
        if cls.get("id"):
            codes.append(str(cls["id"]))
        for extra in item.get("additionalClassifications", []) or []:
            if extra.get("id"):
                codes.append(str(extra["id"]))
    return sorted(set(codes))


def _stage(release: dict) -> tuple[str, bool]:
    tags = release.get("tag") or []
    if any(t in ("planning", "planningUpdate") for t in tags):
        return "planning", True
    if any(t in ("award", "awardUpdate", "contract") for t in tags):
        return "award", False
    return "tender", False


def store_raw(cur, source: str, release: dict) -> None:
    cur.execute(
        """
        insert into raw_release (source, ocid, release_id, payload, source_updated_at)
        values (%s, %s, %s, %s, %s)
        on conflict (source, ocid, release_id) do nothing
        """,
        (source, release.get("ocid"), release.get("id"),
         psycopg_json(release), _dt(release.get("date"))),
    )


def psycopg_json(obj):
    from psycopg.types.json import Jsonb
    return Jsonb(obj)


def upsert_release(cur, source: str, release: dict) -> bool:
    """Parse one OCDS release into procurement/lot/award (and pipeline_entry
    for planning releases). Returns True if a canonical row was written."""
    ocid = release.get("ocid")
    if not ocid:
        return False

    store_raw(cur, source, release)

    tender = release.get("tender") or {}
    buyer = release.get("buyer") or {}
    parties = {p.get("id"): p for p in release.get("parties", []) or []}
    buyer_party = parties.get(buyer.get("id"), buyer)
    buyer_name = buyer_party.get("name") or buyer.get("name")
    scheme_id = ((buyer_party.get("identifier") or {}).get("scheme"),
                 (buyer_party.get("identifier") or {}).get("id"))
    ch_number = scheme_id[1] if scheme_id[0] in ("GB-COH", "COH") else None

    buyer_id = upsert_organisation(cur, buyer_name, "buyer", source, ch_number)

    stage, is_pipeline = _stage(release)
    cpvs = _cpvs(tender)
    title = tender.get("title") or release.get("title")
    description = tender.get("description") or release.get("description")
    sectors, disciplines = classify(title, description, cpvs)

    value = tender.get("value") or {}
    min_value = tender.get("minValue") or {}
    period = tender.get("tenderPeriod") or {}

    cur.execute(
        """
        insert into procurement (ocid, source, title, description, status, stage,
                                 buyer_id, published_at, deadline_at,
                                 value_min, value_max, notice_type, is_pipeline,
                                 sector, discipline, updated_at)
        values (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, now())
        on conflict (source, ocid) do update set
          title = excluded.title, description = excluded.description,
          status = excluded.status, stage = excluded.stage,
          buyer_id = coalesce(excluded.buyer_id, procurement.buyer_id),
          published_at = coalesce(excluded.published_at, procurement.published_at),
          deadline_at = coalesce(excluded.deadline_at, procurement.deadline_at),
          value_min = coalesce(excluded.value_min, procurement.value_min),
          value_max = coalesce(excluded.value_max, procurement.value_max),
          notice_type = coalesce(excluded.notice_type, procurement.notice_type),
          is_pipeline = excluded.is_pipeline,
          sector = excluded.sector, discipline = excluded.discipline,
          updated_at = now()
        returning id
        """,
        (ocid, source, title, description, tender.get("status"), stage,
         buyer_id, _dt(release.get("date")), _dt(period.get("endDate")),
         _num(min_value.get("amount")), _num(value.get("amount")),
         (tender.get("mainProcurementCategory") or stage), is_pipeline,
         sectors, disciplines),
    )
    procurement_id = cur.fetchone()["id"]

    for lot in tender.get("lots", []) or []:
        cur.execute(
            """
            insert into lot (procurement_id, lot_number, title, value, cpv_codes)
            values (%s, %s, %s, %s, %s)
            on conflict (procurement_id, lot_number) do update
              set title = excluded.title, value = excluded.value,
                  cpv_codes = excluded.cpv_codes
            """,
            (procurement_id, str(lot.get("id") or lot.get("lotNumber") or "1"),
             lot.get("title"), _num((lot.get("value") or {}).get("amount")), cpvs),
        )

    for aw in release.get("awards", []) or []:
        awarded_at = _dt(aw.get("date"))
        for supplier in aw.get("suppliers", []) or [None]:
            supplier_party = parties.get((supplier or {}).get("id"), supplier or {})
            supplier_id = upsert_organisation(
                cur, supplier_party.get("name") or (supplier or {}).get("name"),
                "supplier", source)
            cur.execute(
                """
                insert into award (procurement_id, ocds_award_id, supplier_id,
                                   value, awarded_at)
                values (%s, %s, %s, %s, %s)
                on conflict (procurement_id, ocds_award_id, supplier_id) do update
                  set value = excluded.value,
                      awarded_at = coalesce(excluded.awarded_at, award.awarded_at)
                """,
                (procurement_id, str(aw.get("id") or ""), supplier_id,
                 _num((aw.get("value") or {}).get("amount")), awarded_at),
            )

    if is_pipeline:
        milestones = tender.get("milestones", []) or []
        expected = next((_dt(m.get("dueDate")) for m in milestones
                         if m.get("dueDate")), None)
        cur.execute(
            """
            insert into pipeline_entry (source, external_ref, buyer_id, title,
                                        description, expected_date,
                                        estimated_value, sector, updated_at)
            values (%s, %s, %s, %s, %s, %s, %s, %s, now())
            on conflict (source, external_ref) do update set
              buyer_id = coalesce(excluded.buyer_id, pipeline_entry.buyer_id),
              title = excluded.title, description = excluded.description,
              expected_date = coalesce(excluded.expected_date, pipeline_entry.expected_date),
              estimated_value = coalesce(excluded.estimated_value, pipeline_entry.estimated_value),
              sector = excluded.sector, updated_at = now()
            """,
            ("fts_s93" if source == "fts" else source, ocid, buyer_id, title,
             description, expected.date() if expected else None,
             _num(value.get("amount")), sectors),
        )

    return True
