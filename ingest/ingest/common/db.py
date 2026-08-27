"""Postgres connection helpers. All ETL connects with the service-role
database URL (SUPABASE_DB_URL), which bypasses RLS — server-side only."""

import os
from contextlib import contextmanager

import psycopg
from psycopg.rows import dict_row


def db_url() -> str:
    url = os.environ.get("SUPABASE_DB_URL")
    if not url:
        raise SystemExit("SUPABASE_DB_URL is not set")
    return url


@contextmanager
def connect():
    with psycopg.connect(db_url(), row_factory=dict_row) as conn:
        yield conn


def upsert_organisation(cur, name: str, org_type: str, source: str,
                        ch_number: str | None = None) -> str | None:
    """Resolve a party name to an organisation id, via the alias table first
    so admin-approved merges stick. Creates the organisation if unseen."""
    if not name or not name.strip():
        return None
    name = " ".join(name.split())

    cur.execute(
        "select organisation_id as id from organisation_alias where lower(alias) = lower(%s) limit 1",
        (name,),
    )
    row = cur.fetchone()
    if row:
        return row["id"]

    cur.execute(
        """
        insert into organisation (canonical_name, org_type, companies_house_number)
        values (%s, %s, %s)
        on conflict (lower(canonical_name)) do update
          set org_type = case
                when organisation.org_type is distinct from excluded.org_type
                 and organisation.org_type is not null then 'both'
                else coalesce(excluded.org_type, organisation.org_type) end,
              companies_house_number =
                coalesce(organisation.companies_house_number, excluded.companies_house_number)
        returning id
        """,
        (name, org_type, ch_number),
    )
    org_id = cur.fetchone()["id"]
    cur.execute(
        """
        insert into organisation_alias (organisation_id, alias, source, confidence)
        values (%s, %s, %s, 1.0) on conflict do nothing
        """,
        (org_id, name, source),
    )
    return org_id
