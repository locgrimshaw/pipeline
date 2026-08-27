# Runbook

The bus-factor mitigation (spec §11): no undocumented manual steps. If a step
isn't in here, it doesn't exist. A second person must have GitHub admin on this
repo **and** Supabase project access from month one.

## The system in one paragraph

GitHub Actions runs Python ETL on schedules (see table below), writing to
Supabase Postgres with the service-role key. The React SPA is built by Actions
and served from GitHub Pages as an empty shell; users authenticate with
Supabase Auth (magic link, practice domain only) and all data access goes
through RLS. Migrations in `supabase/migrations/` are applied by the `migrate`
workflow on merge to `main`.

## Schedules

| Workflow | Cadence (UTC) | Command | Notes |
|---|---|---|---|
| `ingest-fts` | every 3h at :17 | `python -m ingest fts` | Watermark-windowed; missed runs self-heal |
| `ingest-pcs` | daily 05:23 | `pcs` + `sell2wales` | Two jobs in one workflow |
| `ingest-planning` | daily 04:41 | `planning` | |
| `derive-frameworks` | nightly 02:07 | `derive` | Expiry alerts + merge proposals |
| `digest-email` | weekdays 07:00 | `digest` | Only emails leads with content |
| `backup` | Sundays 03:31 | `pg_dump` | Artifact retained 90 days |
| `backfill-cf` | manual | `cf-backfill --from YYYY-MM-DD` | Run once at setup, in yearly slices |
| `migrate` | on merge to `main` | `scripts/migrate.sh` | Also manual-dispatchable |
| `deploy-app` | on merge to `main` | Vite build → Pages | |

## Routine operations

**Check health**: open `/admin/health` in the app, or the Actions tab. A stale
source shows red in the app. If Slack webhook is configured, failures post
there automatically.

**Run an ingest by hand**: Actions → workflow → "Run workflow". Or locally:
`cd ingest && SUPABASE_DB_URL=... python -m ingest fts`.

**Weekly entity-resolution review** (~20 min): `/admin/merge` in the app.
Approve or reject the proposed organisation merges. This is what keeps buyer
names clean and the tool trustworthy.

**Grant a user a role**: Supabase dashboard → Authentication → select user →
edit `app_metadata`, set `{"app_role": "contributor"}` (or `lead` / `admin`).
Absence of the key means `reader`. The user must sign out/in to pick it up.
Also add them to the `person` table with `user_id` set to their auth id if
they should own pursuits, relationships, or receive digests.

**Add a sector lead to the digest**: insert/update their `person` row:
`role = 'sector_lead'`, `sector = '{rail,energy}'`, correct `email`.

**Enter framework positions**: Supabase Table Editor on `framework` and
`framework_position` (or build the admin form — v1 accepts the table editor).
Always set `expiry_date` and `lead_person_id`; unowned expiries show red on
the dashboard for a reason.

## Failure recovery

**An ingest failed**: read the run log in Actions; the error is also in
`ingest_run.error`. Fix the cause (usually an upstream API change — see
`docs/source-register.md`) and re-run the workflow. The watermark only
advances on success, so no data is skipped.

**A migration failed**: the runner applies each file in a transaction, so the
database is left at the last good migration. Fix the SQL, merge, and the
workflow re-runs. Never edit an applied migration file — add a new one.

**Restore from backup**: download the latest `pg-dump-*` artifact from the
`backup` workflow (or use Supabase's own daily backup). Restore with
`pg_restore -d "$SUPABASE_DB_URL" --clean --no-owner file.dump`.
Rehearse this once before rollout.

**Supabase project lost entirely**: create a new project, run
`scripts/migrate.sh`, restore the latest dump, update the two repository
variables (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`) and the
`SUPABASE_DB_URL` secret, re-run `deploy-app`.

## Holiday checklist (the "can I go on holiday" test)

1. Second person has GitHub admin + Supabase owner access.
2. Slack failure webhook is live (test with a deliberately failing dispatch).
3. `/admin/health` is green across sources.
4. The merge queue is empty-ish.
5. This runbook is current.
