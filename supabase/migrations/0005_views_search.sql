-- Search and aggregate views. All views set security_invoker so the caller's
-- RLS applies (spec §5 constraint 4: aggregates in Postgres, not JavaScript).

-- Full-text search over notices.
alter table procurement add column search tsvector
  generated always as (
    to_tsvector('english', coalesce(title, '') || ' ' || coalesce(description, ''))
  ) stored;
create index procurement_search_idx on procurement using gin (search);

-- Ingest health: latest run + last successful watermark per source, for
-- /admin/health and the staleness stamps on every screen.
create view v_ingest_health
with (security_invoker = true) as
select source,
       max(started_at)                                        as last_run_at,
       max(started_at) filter (where status = 'success')      as last_success_at,
       max(last_successful_watermark)
         filter (where status = 'success')                    as watermark,
       (array_agg(status order by started_at desc))[1]        as latest_status,
       (array_agg(error  order by started_at desc))[1]        as latest_error
from ingest_run
group by source;

-- Framework expiry countdown, driving the dashboard and the 15/12/6-month alerts.
create view v_framework_expiry
with (security_invoker = true) as
select fp.id, fp.framework_id, f.name as framework_name, fp.lot_number,
       fp.status, fp.our_role, fp.expiry_date,
       coalesce(fp.expiry_date, f.end_date) as effective_expiry,
       (coalesce(fp.expiry_date, f.end_date) - current_date) as days_to_expiry,
       fp.lead_person_id, p.name as lead_name, p.email as lead_email
from framework_position fp
join framework f on f.id = fp.framework_id
left join person p on p.id = fp.lead_person_id
where fp.status in ('appointed', 'reserve');

-- Competitor awards (spec: derived view over award + competitor).
create view v_competitor_award
with (security_invoker = true) as
select a.id as award_id, a.value, a.awarded_at, a.framework_id,
       o.id as supplier_id, o.canonical_name as supplier_name,
       c.sectors as watched_sectors,
       pr.id as procurement_id, pr.title, pr.sector, pr.buyer_id
from award a
join competitor c   on c.organisation_id = a.supplier_id
join organisation o on o.id = a.supplier_id
join procurement pr on pr.id = a.procurement_id
where c.watch;

-- "Have we seen this before" — pursuit history per buyer. Excludes the
-- commercial fields; the app joins pursuit_commercial separately so its RLS
-- decides who sees fees and loss reasons.
create view v_buyer_pursuit_history
with (security_invoker = true) as
select pr.buyer_id, pu.id as pursuit_id, pu.name, pu.sector, pu.stage,
       pu.bid_no_bid, pu.outcome, pu.outcome_date,
       p.name as lead_name
from pursuit pu
join procurement pr on pr.id = pu.procurement_id
left join person p on p.id = pu.lead_person_id
where pr.buyer_id is not null;

-- Planning applications as GeoJSON for the MapLibre view.
create view v_planning_geojson
with (security_invoker = true) as
select id, uas_reference, lpa, description, decision, decision_date,
       use_class, floorspace, flagged_sector,
       extensions.st_asgeojson(geom)::jsonb as geometry
from planning_application
where geom is not null;

-- Dashboard aggregates: sector counts of open notices.
create view v_sector_summary
with (security_invoker = true) as
select unnest(sector) as sector,
       count(*) filter (where deadline_at > now())           as open_notices,
       count(*) filter (where is_pipeline)                   as pipeline_entries,
       count(*) filter (where published_at > now() - interval '7 days') as new_this_week
from procurement
group by 1;
