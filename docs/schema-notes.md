# Schema notes

Migrations live in `supabase/migrations/` and are applied in filename order by
`scripts/migrate.sh` (tracked in `public._migrations`). Never edit an applied
migration; add a new file.

## Deviations from the spec's data model (§6)

**`pursuit_commercial` split out of `pursuit`.** The spec lists `fee_bid`,
`decision_rationale` and `loss_reason` as columns on `pursuit` but requires
them "behind their own RLS policy restricted to bid team, sector leads and
directors". Postgres RLS is row-level, not field-level, so those three columns
live in a 1:1 side table `pursuit_commercial` whose SELECT/write policies
require the `lead` role. The app queries it separately and renders nothing
when RLS returns no row. This was decided before building the UI precisely
because "retrofitting field-level access is miserable".

**`org_merge_proposal` and `alert` added.** Not in the spec's table list but
implied by §6 (entity-resolution review screen) and §8 (framework expiry
alerting at 15/12/6 months). `alert` has a unique key on
`(kind, entity_type, entity_id, due_date)` so the nightly derivation is
idempotent; `sent_at` stops the digest repeating itself.

**`competitor_award` is the view `v_competitor_award`**, as the spec suggests
("derived view").

**`person.user_id`** links a directory row to `auth.users` so `watchlist` and
`saved_search` can be scoped to "my rows" via `app.current_person_id()`.

## Roles

JWT `app_metadata.app_role` ∈ `reader | contributor | lead | admin`; absent
means `reader`. Helpers: `app.role()`, `app.role_at_least(text)`. Set per-user
in the Supabase dashboard (see runbook). The ETL uses the service-role key and
bypasses RLS entirely — no write policies exist for ingested tables.

| Table group | read | write |
|---|---|---|
| Ingested (procurement, award, organisation, …) | any authenticated | service role only |
| framework_position, pursuit, relationship, competitor | any authenticated | contributor+ |
| pursuit_commercial | **lead+** | **lead+** |
| person | any authenticated | admin |
| watchlist, saved_search | own rows | own rows |
| org_merge_proposal, ingest_run | admin / any authenticated | admin / service |

Audit: `updated_by`/`updated_at` are stamped by the `app.touch_audit()`
trigger on practice-table writes (spec §9).

## Entity resolution

`organisation` is unique on `lower(canonical_name)`; every source name seen is
recorded in `organisation_alias`. Ingest resolves through the alias table
first, so approved merges stick for future ingests. The nightly derivation
proposes merges with `pg_trgm` similarity ≥ 0.55 into `org_merge_proposal`;
`/admin/merge` calls `merge_organisations(keep, merge)` (security definer,
admin-gated) which rewrites FKs, folds aliases, and deletes the duplicate.

## Search

`procurement.search` is a stored generated `tsvector` over title+description
with a GIN index; `search_procurement()` RPC does websearch-syntax queries
with rank ordering, sector/stage filters and pagination — the SPA never pulls
rows to filter client-side (spec §5 constraint 4).

## Views

All views are `security_invoker = true` so caller RLS applies. Aggregates the
dashboard needs (`v_sector_summary`, `v_framework_expiry`, `v_ingest_health`)
are computed in Postgres, not JavaScript.
