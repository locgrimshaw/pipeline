-- Hardening from Supabase security advisors after first deploy.

-- The migration ledger is service-side bookkeeping. Enabling RLS with no
-- policies blocks all PostgREST access (anon and authenticated alike);
-- scripts/migrate.sh connects directly as the service role, which bypasses
-- RLS, so the runner is unaffected.
alter table public._migrations enable row level security;

-- Pin function search paths (advisor 0011). Bodies use schema-qualified or
-- pg_catalog references, so an empty path is safe; search_procurement reads
-- unqualified public tables, so it pins to public.
alter function app.role() set search_path = '';
alter function app.role_at_least(text) set search_path = '';
alter function app.current_person_id() set search_path = '';
alter function app.touch_audit() set search_path = '';
alter function public.merge_organisations(uuid, uuid) set search_path = '';
alter function public.search_procurement(text, text, text, int, int) set search_path = public;
