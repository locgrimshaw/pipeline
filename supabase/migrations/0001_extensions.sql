-- Extensions used across the schema. On Supabase these install into the
-- `extensions` schema (pre-created there; the guard makes plain Postgres
-- work too). pg_cron is enabled from the dashboard, not here.
create schema if not exists extensions;
create extension if not exists pg_trgm with schema extensions;
create extension if not exists postgis with schema extensions;
create extension if not exists vector with schema extensions;

-- Private schema for helper functions that must not be exposed over the API.
create schema if not exists app;
