-- Public (ingested) half of the data model — spec §6.
-- Raw payloads are stored verbatim and never mutated; everything canonical
-- is re-derivable from raw_release.

create table raw_release (
  id                uuid primary key default gen_random_uuid(),
  source            text not null,
  ocid              text,
  release_id        text,
  payload           jsonb not null,
  fetched_at        timestamptz not null default now(),
  source_updated_at timestamptz,
  unique (source, ocid, release_id)
);

create table organisation (
  id                      uuid primary key default gen_random_uuid(),
  canonical_name          text not null,
  companies_house_number  text,
  org_type                text,          -- buyer | supplier | both
  region_itl3             text,
  gss_code                text,
  created_at              timestamptz not null default now()
);
create unique index organisation_name_key on organisation (lower(canonical_name));
create index organisation_name_trgm on organisation
  using gin (canonical_name extensions.gin_trgm_ops);

create table organisation_alias (
  organisation_id uuid not null references organisation (id) on delete cascade,
  alias           text not null,
  source          text not null,
  confidence      numeric,
  primary key (organisation_id, alias, source)
);
create index organisation_alias_trgm on organisation_alias
  using gin (alias extensions.gin_trgm_ops);

create table procurement (
  id            uuid primary key default gen_random_uuid(),
  ocid          text not null,
  source        text not null,
  title         text,
  description   text,
  status        text,
  stage         text,           -- planning | tender | award | contract
  buyer_id      uuid references organisation (id),
  published_at  timestamptz,
  deadline_at   timestamptz,
  value_min     numeric,
  value_max     numeric,
  notice_type   text,
  is_pipeline   boolean not null default false,
  sector        text[] not null default '{}',
  discipline    text[] not null default '{}',
  updated_at    timestamptz not null default now(),
  unique (source, ocid)
);
create index procurement_buyer_idx on procurement (buyer_id);
create index procurement_deadline_idx on procurement (deadline_at);
create index procurement_published_idx on procurement (published_at desc);
create index procurement_sector_idx on procurement using gin (sector);

create table lot (
  id             uuid primary key default gen_random_uuid(),
  procurement_id uuid not null references procurement (id) on delete cascade,
  lot_number     text not null,
  title          text,
  value          numeric,
  cpv_codes      text[] not null default '{}',
  unique (procurement_id, lot_number)
);

create table framework (
  id                 uuid primary key default gen_random_uuid(),
  name               text not null,
  operator_org_id    uuid references organisation (id),
  reference          text,
  start_date         date,
  end_date           date,
  max_value          numeric,
  lot_count          integer,
  call_off_mechanism text,
  notes              text,
  created_at         timestamptz not null default now()
);
create unique index framework_ref_key on framework (lower(name), coalesce(reference, ''));

create table award (
  id             uuid primary key default gen_random_uuid(),
  procurement_id uuid not null references procurement (id) on delete cascade,
  lot_id         uuid references lot (id),
  ocds_award_id  text not null default '',
  supplier_id    uuid references organisation (id),
  value          numeric,
  awarded_at     timestamptz,
  framework_id   uuid references framework (id),
  unique (procurement_id, ocds_award_id, supplier_id)
);
create index award_supplier_idx on award (supplier_id);
create index award_framework_idx on award (framework_id);

create table pipeline_entry (
  id              uuid primary key default gen_random_uuid(),
  source          text not null,   -- fts_s93 | sft | nista | ni_cpd
  external_ref    text not null,
  buyer_id        uuid references organisation (id),
  title           text,
  description     text,
  expected_date   date,
  estimated_value numeric,
  sector          text[] not null default '{}',
  confidence      text,
  updated_at      timestamptz not null default now(),
  unique (source, external_ref)
);

create table planning_application (
  id             uuid primary key default gen_random_uuid(),
  uas_reference  text not null,
  lpa            text not null,
  description    text,
  decision       text,
  decision_date  date,
  geom           extensions.geometry(Point, 4326),
  use_class      text,
  floorspace     numeric,
  flagged_sector text[] not null default '{}',
  updated_at     timestamptz not null default now(),
  unique (uas_reference, lpa)
);
create index planning_geom_idx on planning_application using gist (geom);

create table ingest_run (
  id                        uuid primary key default gen_random_uuid(),
  source                    text not null,
  started_at                timestamptz not null default now(),
  finished_at               timestamptz,
  status                    text not null default 'running',  -- running | success | failure
  records_seen              integer not null default 0,
  records_written           integer not null default 0,
  last_successful_watermark timestamptz,
  error                     text
);
create index ingest_run_source_idx on ingest_run (source, started_at desc);
