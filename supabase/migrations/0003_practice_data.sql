-- Practice (entered) half of the data model — spec §6. This is where the
-- value concentrates.
--
-- Deviation from the spec's single `pursuit` table: fee_bid, loss_reason and
-- decision_rationale live in `pursuit_commercial` (1:1) so the commercially
-- sensitive fields sit behind their own RLS policy from day one. Postgres RLS
-- is row-level, not field-level, and retrofitting field-level access is
-- miserable — see docs/schema-notes.md.

create table person (
  id      uuid primary key default gen_random_uuid(),
  user_id uuid unique,              -- auth.users.id once they first sign in
  name    text not null,
  email   text not null unique,
  studio  text,
  sector  text[] not null default '{}',
  role    text not null default 'staff'
          check (role in ('staff', 'bid_team', 'sector_lead', 'director', 'board', 'admin'))
);

create table framework_position (
  id             uuid primary key default gen_random_uuid(),
  framework_id   uuid not null references framework (id),
  lot_number     text,
  status         text not null default 'appointed'
                 check (status in ('pursuing', 'appointed', 'reserve', 'expired', 'lost')),
  appointed_date date,
  expiry_date    date,
  our_role       text,
  lead_person_id uuid references person (id),
  notes          text,
  updated_by     uuid default auth.uid(),
  updated_at     timestamptz not null default now()
);

create table pursuit (
  id                uuid primary key default gen_random_uuid(),
  procurement_id    uuid references procurement (id),
  pipeline_entry_id uuid references pipeline_entry (id),
  name              text not null,
  sector            text,
  stage             text not null default 'identified'
                    check (stage in ('identified', 'qualifying', 'bidding',
                                     'submitted', 'won', 'lost', 'declined', 'withdrawn')),
  bid_no_bid        text check (bid_no_bid in ('bid', 'no_bid', 'undecided')),
  decision_date     date,
  lead_person_id    uuid references person (id),
  outcome           text,
  outcome_date      date,
  feedback_received boolean,
  updated_by        uuid default auth.uid(),
  updated_at        timestamptz not null default now()
);
create index pursuit_procurement_idx on pursuit (procurement_id);
create index pursuit_stage_idx on pursuit (stage);

-- Commercially sensitive: restricted RLS (lead and above), audit on writes.
create table pursuit_commercial (
  pursuit_id         uuid primary key references pursuit (id) on delete cascade,
  fee_bid            numeric,
  decision_rationale text,
  loss_reason        text,
  updated_by         uuid default auth.uid(),
  updated_at         timestamptz not null default now()
);

create table relationship (
  id              uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references organisation (id),
  person_id       uuid not null references person (id),
  strength        text check (strength in ('strong', 'working', 'weak', 'lapsed')),
  last_contact    date,
  notes           text,
  updated_by      uuid default auth.uid(),
  updated_at      timestamptz not null default now(),
  unique (organisation_id, person_id)
);

create table competitor (
  id              uuid primary key default gen_random_uuid(),
  organisation_id uuid not null unique references organisation (id),
  watch           boolean not null default true,
  sectors         text[] not null default '{}'
);

create table watchlist (
  id          uuid primary key default gen_random_uuid(),
  person_id   uuid not null references person (id),
  entity_type text not null check (entity_type in ('procurement', 'organisation', 'framework', 'pipeline_entry')),
  entity_id   uuid not null,
  created_at  timestamptz not null default now(),
  unique (person_id, entity_type, entity_id)
);

create table saved_search (
  id              uuid primary key default gen_random_uuid(),
  person_id       uuid not null references person (id),
  name            text not null,
  query           jsonb not null,
  alert_frequency text check (alert_frequency in ('weekly', 'none')) default 'weekly'
);

-- Entity-resolution review queue (spec §6): pg_trgm proposes, a human decides.
create table org_merge_proposal (
  id          uuid primary key default gen_random_uuid(),
  keep_org_id uuid not null references organisation (id) on delete cascade,
  merge_org_id uuid not null references organisation (id) on delete cascade,
  similarity  numeric not null,
  status      text not null default 'proposed'
              check (status in ('proposed', 'approved', 'rejected')),
  proposed_at timestamptz not null default now(),
  reviewed_by uuid,
  reviewed_at timestamptz,
  unique (keep_org_id, merge_org_id)
);

-- Generated alerts (framework expiry at 15/12/6 months, etc.), picked up by
-- the weekly digest. Unique key makes generation idempotent.
create table alert (
  id          uuid primary key default gen_random_uuid(),
  kind        text not null,      -- framework_expiry | deadline | pipeline_new
  entity_type text not null,
  entity_id   uuid not null,
  person_id   uuid references person (id),
  due_date    date,
  message     text not null,
  created_at  timestamptz not null default now(),
  sent_at     timestamptz,
  unique (kind, entity_type, entity_id, due_date)
);
