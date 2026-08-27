#!/usr/bin/env bash
# Apply pending SQL migrations from supabase/migrations/ in filename order,
# recording applied files in public._migrations. Idempotent; safe to re-run.
# Usage: SUPABASE_DB_URL=postgres://... ./scripts/migrate.sh
set -euo pipefail

: "${SUPABASE_DB_URL:?SUPABASE_DB_URL is required}"
DIR="$(cd "$(dirname "$0")/.." && pwd)/supabase/migrations"

psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -q -c \
  "create table if not exists public._migrations (
     filename text primary key, applied_at timestamptz not null default now());"

for f in "$DIR"/*.sql; do
  name="$(basename "$f")"
  applied=$(psql "$SUPABASE_DB_URL" -tA -c \
    "select 1 from public._migrations where filename = '$name'")
  if [ "$applied" = "1" ]; then
    echo "skip  $name"
    continue
  fi
  echo "apply $name"
  psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -q \
    -c "begin;" -f "$f" \
    -c "insert into public._migrations (filename) values ('$name');" \
    -c "commit;"
done
echo "migrations up to date"
