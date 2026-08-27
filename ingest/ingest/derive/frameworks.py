"""Nightly derivations (derive-frameworks.yml):

1. Framework expiry alerts at 15, 12 and 6 months before effective expiry —
   the single feature most likely to justify the whole project (spec §8).
2. Entity-resolution merge proposals via pg_trgm similarity, feeding the
   /admin/merge review queue. Proposals only; a human approves every merge.
"""

from ..common.db import connect

ALERT_MONTHS = (15, 12, 6)
SIMILARITY_THRESHOLD = 0.55


def generate_expiry_alerts(cur) -> int:
    created = 0
    for months in ALERT_MONTHS:
        cur.execute(
            f"""
            insert into alert (kind, entity_type, entity_id, person_id,
                               due_date, message)
            select 'framework_expiry', 'framework_position', v.id,
                   v.lead_person_id, v.effective_expiry,
                   format('%s%s expires %s ({months}-month notice)%s',
                          v.framework_name,
                          coalesce(' lot ' || v.lot_number, ''),
                          to_char(v.effective_expiry, 'DD Mon YYYY'),
                          case when v.lead_person_id is null
                               then ' — NO RENEWAL OWNER ASSIGNED' else '' end)
            from v_framework_expiry v
            where v.effective_expiry is not null
              and v.effective_expiry <= current_date + interval '{months} months'
              and v.effective_expiry > current_date + interval '{months - 1} months'
            on conflict (kind, entity_type, entity_id, due_date) do nothing
            """,
        )
        created += cur.rowcount
    return created


def propose_org_merges(cur) -> int:
    cur.execute(
        """
        insert into org_merge_proposal (keep_org_id, merge_org_id, similarity)
        select distinct on (least(a.id, b.id), greatest(a.id, b.id))
               a.id, b.id,
               extensions.similarity(a.canonical_name, b.canonical_name)
        from organisation a
        join organisation b
          on a.id < b.id
         and a.canonical_name operator(extensions.%%) b.canonical_name
         and extensions.similarity(a.canonical_name, b.canonical_name) >= %s
        where not exists (
          select 1 from org_merge_proposal p
          where (p.keep_org_id, p.merge_org_id) in ((a.id, b.id), (b.id, a.id)))
        on conflict do nothing
        """,
        (SIMILARITY_THRESHOLD,),
    )
    return cur.rowcount


def run() -> None:
    with connect() as conn, conn.cursor() as cur:
        alerts = generate_expiry_alerts(cur)
        proposals = propose_org_merges(cur)
        conn.commit()
        print(f"[derive] {alerts} expiry alerts, {proposals} merge proposals")
