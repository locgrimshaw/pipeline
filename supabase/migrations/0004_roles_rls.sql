-- Roles and row-level security — spec §9.
-- App roles are carried in the JWT (auth.users.raw_app_meta_data ->> 'app_role',
-- set by an admin; users cannot write their own app_metadata). Everyone
-- authenticated defaults to 'reader'. Rank: reader < contributor < lead < admin.
--
-- The Actions ETL uses the service-role key, which bypasses RLS entirely, so
-- no write policies exist for ingested tables.

create or replace function app.role()
returns text
language sql stable
as $$
  select coalesce(auth.jwt() -> 'app_metadata' ->> 'app_role', 'reader');
$$;

create or replace function app.role_at_least(required text)
returns boolean
language sql stable
as $$
  select array_position(array['reader', 'contributor', 'lead', 'admin'], app.role())
      >= array_position(array['reader', 'contributor', 'lead', 'admin'], required);
$$;

create or replace function app.current_person_id()
returns uuid
language sql stable
as $$
  select id from public.person where user_id = auth.uid();
$$;

-- ── Ingested tables: read for any authenticated user, no client writes ──────
do $$
declare t text;
begin
  foreach t in array array[
    'raw_release', 'organisation', 'organisation_alias', 'procurement', 'lot',
    'framework', 'award', 'pipeline_entry', 'planning_application', 'ingest_run'
  ] loop
    execute format('alter table %I enable row level security', t);
    execute format(
      'create policy %I on %I for select to authenticated using (true)',
      t || '_read', t);
  end loop;
end $$;

-- ── Practice tables ──────────────────────────────────────────────────────────
alter table person enable row level security;
create policy person_read  on person for select to authenticated using (true);
create policy person_admin on person for all to authenticated
  using (app.role_at_least('admin')) with check (app.role_at_least('admin'));

alter table framework_position enable row level security;
create policy fp_read  on framework_position for select to authenticated using (true);
create policy fp_write on framework_position for all to authenticated
  using (app.role_at_least('contributor')) with check (app.role_at_least('contributor'));

alter table pursuit enable row level security;
create policy pursuit_read  on pursuit for select to authenticated using (true);
create policy pursuit_write on pursuit for all to authenticated
  using (app.role_at_least('contributor')) with check (app.role_at_least('contributor'));

-- Commercially sensitive: visible and writable only to lead and above.
alter table pursuit_commercial enable row level security;
create policy pc_read  on pursuit_commercial for select to authenticated
  using (app.role_at_least('lead'));
create policy pc_write on pursuit_commercial for all to authenticated
  using (app.role_at_least('lead')) with check (app.role_at_least('lead'));

alter table relationship enable row level security;
create policy rel_read  on relationship for select to authenticated using (true);
create policy rel_write on relationship for all to authenticated
  using (app.role_at_least('contributor')) with check (app.role_at_least('contributor'));

alter table competitor enable row level security;
create policy comp_read  on competitor for select to authenticated using (true);
create policy comp_write on competitor for all to authenticated
  using (app.role_at_least('contributor')) with check (app.role_at_least('contributor'));

-- Personal tables: own rows only.
alter table watchlist enable row level security;
create policy watchlist_own on watchlist for all to authenticated
  using (person_id = app.current_person_id())
  with check (person_id = app.current_person_id());

alter table saved_search enable row level security;
create policy saved_search_own on saved_search for all to authenticated
  using (person_id = app.current_person_id())
  with check (person_id = app.current_person_id());

-- Admin-only surfaces.
alter table org_merge_proposal enable row level security;
create policy omp_admin on org_merge_proposal for all to authenticated
  using (app.role_at_least('admin')) with check (app.role_at_least('admin'));

alter table alert enable row level security;
create policy alert_read on alert for select to authenticated
  using (person_id is null or person_id = app.current_person_id()
         or app.role_at_least('admin'));

-- Audit trigger: stamp updated_by/updated_at on practice-table writes.
create or replace function app.touch_audit()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  new.updated_by := coalesce(auth.uid(), new.updated_by);
  return new;
end;
$$;

do $$
declare t text;
begin
  foreach t in array array[
    'framework_position', 'pursuit', 'pursuit_commercial', 'relationship'
  ] loop
    execute format(
      'create trigger %I before insert or update on %I
       for each row execute function app.touch_audit()',
      t || '_audit', t);
  end loop;
end $$;
