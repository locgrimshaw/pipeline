# Public Sector Pipeline Tracker

Internal tool for a 500-person architecture practice. One-third public
procurement data ingestion, two-thirds practice knowledge base: framework
positions, pursuit history, win/loss, and buyer relationships.

Built per `docs/spec.md` (Draft v1.0, August 2026). Architecture is
**GitHub + Supabase only** — no other runtime to maintain.

```
GitHub Actions (scheduled ETL, Python)
        │  service-role key (server-side only)
        ▼
Supabase (Postgres + Auth + RLS + Storage)
        │  anon key + RLS
        ▼
React + Vite SPA → GitHub Pages (empty shell, all data fetched post-auth)
```

## Repository layout

| Path | Contents |
|---|---|
| `.github/workflows/` | Scheduled ETL, migrations, app build + deploy, weekly backup |
| `ingest/` | Python: one module per source behind a shared adapter interface |
| `supabase/migrations/` | Version-controlled SQL migrations, applied via Actions on merge to `main` |
| `app/` | React + Vite SPA (supabase-js, MapLibre GL) |
| `docs/` | Spec, runbook, source register, schema notes, security write-up |
| `scripts/` | Migration runner and operational scripts |

## Quickstart (development)

1. Create a Supabase project (Pro). Enable extensions: `pg_trgm`, `postgis`,
   `vector`. Restrict Auth signups to the practice email domain.
2. Apply migrations: `SUPABASE_DB_URL=postgres://... ./scripts/migrate.sh`
3. Ingest locally:
   ```
   cd ingest
   pip install -r requirements.txt
   SUPABASE_DB_URL=postgres://... python -m ingest fts
   ```
4. Run the app:
   ```
   cd app
   cp .env.example .env   # fill in VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY
   npm install && npm run dev
   ```

## Secrets and variables (GitHub → Settings)

| Name | Type | Used by |
|---|---|---|
| `SUPABASE_DB_URL` | secret | All ingest workflows, migrations, backup |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASS` / `DIGEST_FROM` | secret | Weekly digest |
| `SLACK_WEBHOOK_URL` | secret (optional) | Ingest failure notifications |
| `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` | repository variables | App build (anon key is public by design; RLS protects data) |

## Status vs build plan (spec §10)

- [x] Phase 2 scaffold — full schema, FTS / Contracts Finder / PCS adapters,
      entity-resolution queue, admin health screen
- [x] Phase 3 scaffold — read-only app: search, notice, buyer, supplier,
      framework pages
- [x] Phase 4 scaffold — framework register/positions, pursuits, win/loss
- [x] Phase 5 scaffold — weekly digest, framework expiry alerts, saved searches
- [ ] Phase 0 — **written sign-off on ownership and IT/data approval.
      Required before this runs against real practice data** (spec §12)
- [ ] Phase 1 spike — verify live API endpoints against `docs/source-register.md`
      and adjust adapters to real payloads

## Operational notes

- Every ingest is idempotent and watermark-windowed (`ingest_run` table);
  a missed scheduled run self-heals on the next one.
- `/admin/health` in the app surfaces last successful watermark per source.
  Silent staleness is the failure mode — see `docs/runbook.md`.
- The GitHub Pages bundle contains **no data**. See `docs/security.md`
  before raising with IT.
