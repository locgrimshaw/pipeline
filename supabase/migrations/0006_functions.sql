-- Admin entity-resolution merge, called from /admin/merge. Security definer so
-- it can rewrite FKs across tables; gated on the admin app role.
create or replace function app.merge_organisations(p_keep uuid, p_merge uuid)
returns void
language plpgsql
security definer
set search_path = public, app
as $$
begin
  if not app.role_at_least('admin') then
    raise exception 'admin role required';
  end if;
  if p_keep = p_merge then
    raise exception 'cannot merge an organisation into itself';
  end if;

  -- Preserve the merged name as an alias of the kept organisation.
  insert into organisation_alias (organisation_id, alias, source, confidence)
  select p_keep, canonical_name, 'merge', 1.0 from organisation where id = p_merge
  on conflict do nothing;

  update organisation_alias set organisation_id = p_keep
    where organisation_id = p_merge
      and not exists (
        select 1 from organisation_alias oa
        where oa.organisation_id = p_keep
          and oa.alias = organisation_alias.alias
          and oa.source = organisation_alias.source);
  delete from organisation_alias where organisation_id = p_merge;

  update procurement    set buyer_id = p_keep where buyer_id = p_merge;
  update pipeline_entry set buyer_id = p_keep where buyer_id = p_merge;
  update award          set supplier_id = p_keep where supplier_id = p_merge;
  update framework      set operator_org_id = p_keep where operator_org_id = p_merge;
  update relationship   set organisation_id = p_keep where organisation_id = p_merge
    and not exists (select 1 from relationship r
                    where r.organisation_id = p_keep
                      and r.person_id = relationship.person_id);
  delete from relationship where organisation_id = p_merge;
  update competitor set organisation_id = p_keep where organisation_id = p_merge
    and not exists (select 1 from competitor c where c.organisation_id = p_keep);
  delete from competitor where organisation_id = p_merge;

  update org_merge_proposal
     set status = 'approved', reviewed_by = auth.uid(), reviewed_at = now()
   where keep_org_id = p_keep and merge_org_id = p_merge;
  delete from org_merge_proposal
   where merge_org_id = p_merge and status = 'proposed';

  delete from organisation where id = p_merge;
end;
$$;

revoke execute on function app.merge_organisations(uuid, uuid) from public;
grant execute on function app.merge_organisations(uuid, uuid) to authenticated;

-- Public wrapper so supabase-js can call it without exposing the app schema
-- over PostgREST.
create or replace function public.merge_organisations(p_keep uuid, p_merge uuid)
returns void
language sql
security invoker
as $$ select app.merge_organisations(p_keep, p_merge); $$;
grant execute on function public.merge_organisations(uuid, uuid) to authenticated;

-- Full-text search RPC used by /search (keeps ranking in Postgres).
create or replace function public.search_procurement(
  q text,
  p_sector text default null,
  p_stage text default null,
  p_limit int default 50,
  p_offset int default 0
)
returns setof procurement
language sql stable
security invoker
as $$
  select p.*
  from procurement p
  where (q is null or q = '' or p.search @@ websearch_to_tsquery('english', q))
    and (p_sector is null or p_sector = any (p.sector))
    and (p_stage is null or p.stage = p_stage)
  order by case when q is null or q = ''
                then extract(epoch from p.published_at)
                else ts_rank(p.search, websearch_to_tsquery('english', q))::float8
           end desc nulls last
  limit p_limit offset p_offset;
$$;

grant execute on function public.search_procurement(text, text, text, int, int) to authenticated;

grant usage on schema app to authenticated;
