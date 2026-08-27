# Public Sector Pipeline Tracker
## Internal tool specification — 500-person architecture practice

*Draft v1.0 — August 2026*
*Supersedes the commercial business plan. Appendices A and B of that document remain valid as the underlying data source register.*

---

## 1. What changes when it stops being a product

Removing the commercial layer removes most of the hard parts, and adds a few new ones.

**Gone:**
- SEO, public pages, static site generation at scale — the single biggest architectural driver in the original spec
- Billing, subscription tiers, freemium mechanics, marketing site
- Multi-tenancy, per-account row isolation, seat management
- Competing on breadth. You no longer need to serve every practice in the UK, only this one
- The Grimshaw IP conflict flagged in the original §2.10 — if it's built for the employer, on employer time, as an employer asset, the ownership question resolves itself. Get that stated in writing anyway, before the first commit

**New:**
- It has to survive you. An internal tool with one author is a liability the day that author is busy on a live project
- It has to earn its place against tools the practice may already pay for (Glenigan, Barbour ABI, Stotles, Tenders Direct)
- It carries practice-confidential data — bid/no-bid decisions, fee levels, win/loss reasons, client relationship notes — which changes the security posture completely
- Users are colleagues. They will tell you when it's wrong, and they will stop using it silently if it's slow

**The reframe that matters:** at 10–250 staff, the problem is *finding* opportunities. At 500 staff across aviation, rail, energy, data centres and mixed-use, the problem is different — the practice already hears about most relevant work through relationships and sector leads. The problem is **institutional memory and coordination**: who have we bid to, what did we charge, which framework are we on, when does it expire, who owns the relationship, and why did we lose the last one. No external tool can ever hold that, because it's your data.

So the tool is roughly one-third public data ingestion and two-thirds practice knowledge base. Build it that way round.

---

## 2. Business case

### What it replaces or supplements

| Currently | Typical cost | What the tool covers | What it doesn't |
|---|---|---|---|
| Glenigan / Barbour ABI | £10k–£20k+/yr | Public sector notices, awards, frameworks, forward pipeline | Private sector projects, pre-planning intelligence, phone-verified leads |
| Stotles or similar | £5.7k–£11.9k/yr | Same, plus buyer/supplier profiles | AI bid drafting |
| Manual portal checking | 0.2–0.5 FTE spread across sector leads | All of it | — |
| Spreadsheets and inboxes | Free, and expensive | Framework register, pursuit log, win/loss | — |

Be honest in the paper you put to the board: this **supplements** Glenigan rather than replacing it, because Glenigan's private-sector and pre-planning coverage cannot be reconstructed from open data. Where it wins outright is the internal layer — framework positions, pursuit history, win/loss — which no subscription provides at any price.

### Cost to run

| Item | Cost |
|---|---|
| Supabase Pro (1 project) | ~$25/mo |
| GitHub Actions minutes (private repo) | Within Team/Enterprise allowance for this workload; budget ~£10–20/mo if overage |
| Domain (optional, internal DNS) | ~£15/yr |
| **Total** | **~£30–50/month** |

Build cost is the real number: 3–6 months of part-time development for a working v1, then ongoing maintenance of perhaps half a day a fortnight. Cost that at internal charge-out rates and present it honestly — this is not free, it's cheaper than a subscription and it produces an asset the practice owns.

### Payback

If it saves each of six sector leads two hours a month, that's ~150 hours a year. If it prevents **one** missed framework re-tender, it has paid for itself for a decade. Frame the business case on the second point, not the first — the missed-framework risk is what senior people actually worry about.

---

## 3. Users and what they need

| User | Count | Primary job | Key features |
|---|---|---|---|
| **Sector leads** (aviation, rail, energy, data centres, education, health, housing, civic) | 6–10 | Know what's coming in my sector 12–24 months out | Sector dashboard, pipeline notices, programme tracker, framework expiry |
| **Bid / work-winning team** | 3–8 | Manage live pursuits, hit deadlines, reuse content | Pursuit tracker, deadline view, document links, past-bid lookup |
| **Regional/studio directors** | 5–15 | Where is our work coming from, what have we won and lost | Buyer relationship map, win/loss, regional filters |
| **Board / management** | ~8 | Portfolio view, framework exposure, sector concentration | Summary dashboard, exports |
| **Everyone else** | ~470 | Occasional lookup: "have we worked for this client before?" | Search, read-only |

Design for the sector leads. They are the people whose behaviour the tool needs to change, and if it doesn't fit their week it doesn't get used.

**Access model:** read access for the whole practice, write access to pursuits and win/loss for bid team and sector leads, admin for two or three people. Keep it that simple.

---

## 4. Scope

### Sectors to cover from day one

Match the practice's actual portfolio rather than the whole market:

- **Aviation** — airport authorities, terminal programmes, CAA settlements
- **Rail & transit** — Network Rail, TfL, Transport Scotland, metro authorities, HS2 successor programmes
- **Energy** — grid, renewables, nuclear (new build and decommissioning)
- **Data centres** — planning consents, grid connections, operator announcements
- **Education** — DfE, universities, colleges, UKUPC consortia
- **Healthcare** — NHS trusts, ProCure24, NHS SBS
- **Housing & mixed-use** — Homes England, registered providers, LA regeneration
- **Civic, culture & masterplanning** — councils, combined authorities, cultural bodies

### Geographic scope

UK first. Ireland second (cheap, high value, and there's a real cross-border practice case). EU/international only if the practice has active offices pursuing that work — and if so, scope it as programme tracking, not notice ingestion, for the reasons in Appendix B.

### Explicitly out of scope for v1

Private sector projects, pre-planning intelligence, TED, MDB pipelines, below-threshold portal scraping, AI bid drafting, document generation. All of these are defensible later; none belongs in a first internal release.

---

## 5. Architecture — GitHub + Supabase only

```
┌──────────────────────────────────────────────────┐
│  GitHub Actions (scheduled workflows)            │
│  ─ ingest-fts.yml          every 3 hours         │
│  ─ ingest-pcs.yml          daily                 │
│  ─ ingest-planning.yml     daily                 │
│  ─ backfill-cf.yml         manual dispatch       │
│  ─ derive-frameworks.yml   nightly               │
│  ─ digest-email.yml        weekdays 07:00        │
│  Python/Node scripts. Secrets in Actions secrets │
└───────────────────┬──────────────────────────────┘
                    │ service-role key (server-side only)
                    ▼
┌──────────────────────────────────────────────────┐
│  SUPABASE                                        │
│  Postgres  ─ raw + canonical + practice tables   │
│            ─ pg_trgm, tsvector, PostGIS, pgvector│
│  Auth      ─ SSO / magic link, domain-restricted │
│  RLS       ─ role-based read/write policies      │
│  Storage   ─ notice PDFs, bid documents          │
│  Edge Fn   ─ lightweight API endpoints, webhooks │
│  pg_cron   ─ in-database scheduled derivations   │
└───────────────────┬──────────────────────────────┘
                    │ anon key + RLS
                    ▼
┌──────────────────────────────────────────────────┐
│  React + Vite SPA                                │
│  Built by GitHub Actions → GitHub Pages          │
│  MapLibre GL for geography                       │
│  supabase-js client, no backend of its own       │
└──────────────────────────────────────────────────┘
```

### Why this works without Vercel

The original architecture needed Vercel for incremental static regeneration across hundreds of thousands of public pages. That requirement is gone — an internal tool has maybe 50 users and no SEO. A plain client-side SPA on GitHub Pages is entirely sufficient, and arguably better: no server-side rendering means no server-side runtime to maintain.

GitHub Actions replaces Vercel Cron for ETL, and is the better tool for it anyway — longer timeouts, proper Python environment, easier local reproduction, and version-controlled workflow definitions.

### Four constraints you must design around

**1. GitHub Pages sites are publicly reachable.** On anything below Enterprise Cloud with access control, a Pages site is on the open internet even from a private repo. **Mitigation:** the deployed bundle must contain nothing proprietary — no client names, no framework data, no seeded content. It is an empty shell that authenticates against Supabase and fetches everything at runtime, protected by RLS. The Supabase anon key is designed to be public; RLS is what actually protects the data. This is a legitimate pattern, but write it up explicitly for IT sign-off rather than letting someone discover it later. If the practice has Enterprise Cloud, turn on Pages access control and this concern largely goes away.

**2. Scheduled Actions are best-effort.** `schedule:` triggers can be delayed under load and are not guaranteed to fire on time. **Mitigation:** make every ingest idempotent and windowed — always fetch "everything updated since the last successful run recorded in the database," never "everything from the last 3 hours." Store `last_successful_run` per source in a table and read it at the start of each job. A missed run then self-heals on the next one.

**3. No server-side secrets in the browser.** Anything requiring a privileged key — service-role writes, external API keys, email sending — runs in Actions or in a Supabase Edge Function, never in the SPA.

**4. Client-side rendering means the first load fetches everything.** With 50 users this is fine, but be disciplined: paginate, use Postgres views for aggregates rather than pulling rows and summing in JavaScript, and add indexes before you add features.

### Repo layout

```
/pipeline-tracker
  /.github/workflows/      scheduled ETL + build + deploy
  /ingest/                 Python: one module per source, shared adapter interface
  /supabase/migrations/    SQL migrations, version controlled
  /supabase/functions/     Edge Functions
  /app/                    React + Vite SPA
  /docs/                   runbook, source register, schema notes
```

Migrations in the repo, applied via Actions on merge to main. This is the part people skip and regret.

---

## 6. Data model

Two halves. The public half mirrors the original spec; the practice half is new and is where the value concentrates.

### Public data (ingested)

```sql
raw_release        (id, source, ocid, release_id, payload jsonb,
                    fetched_at, source_updated_at)

procurement        (id, ocid, source, title, description, status, stage,
                    buyer_id, published_at, deadline_at, value_min, value_max,
                    notice_type, is_pipeline, sector[], discipline[])

lot                (id, procurement_id, lot_number, title, value, cpv_codes[])

organisation       (id, canonical_name, companies_house_number, org_type,
                    region_itl3, gss_code)
organisation_alias (organisation_id, alias, source, confidence)

award              (id, procurement_id, lot_id, supplier_id, value,
                    awarded_at, framework_id)

framework          (id, name, operator_org_id, reference, start_date, end_date,
                    max_value, lot_count, call_off_mechanism)

pipeline_entry     (id, source, buyer_id, title, expected_date,
                    estimated_value, sector, confidence)   -- s.93, SFT, NISTA, CPD

planning_application (id, uas_reference, lpa, description, decision, decision_date,
                    geom, use_class, floorspace, flagged_sector)  -- DC + major schemes

ingest_run         (id, source, started_at, finished_at, status,
                    records_seen, records_written, last_successful_watermark)
```

### Practice data (entered)

```sql
framework_position (id, framework_id, lot_number, status, appointed_date,
                    expiry_date, our_role, lead_person_id, notes)
                    -- frameworks WE are on. The single most valuable table here.

pursuit            (id, procurement_id, pipeline_entry_id, name, sector,
                    stage, bid_no_bid, decision_date, decision_rationale,
                    lead_person_id, fee_bid, outcome, outcome_date,
                    loss_reason, feedback_received)

relationship       (id, organisation_id, person_id, strength, last_contact,
                    notes)   -- who here knows this client

person             (id, name, email, studio, sector[], role)

competitor         (id, organisation_id, watch, sectors[])
competitor_award   (derived view over award + competitor)

watchlist          (id, person_id, entity_type, entity_id)
saved_search       (id, person_id, name, query jsonb, alert_frequency)
```

**Note on the `pursuit` table.** Fee bid, loss reason and decision rationale are commercially sensitive. Put them behind their own RLS policy restricted to bid team, sector leads and directors — not practice-wide read. Decide this before you build the UI, because retrofitting field-level access is miserable.

### Entity resolution

Same problem as the commercial version, smaller blast radius. OCDS omits organisation identifiers for most parties, so build the alias table with `pg_trgm` similarity proposing merges and a simple admin review screen. With one practice's data volume you can afford a human in the loop — use that. A 20-minute weekly review of proposed merges will keep the buyer list clean, and clean buyer names are what makes the tool feel trustworthy.

---

## 7. Ingestion priority

| Order | Source | Cadence | Why |
|---|---|---|---|
| 1 | Find a Tender OCDS API — live, pipeline (s.93) and preliminary market engagement notices | 3-hourly | Legal backbone plus forward look, one feed |
| 2 | Contracts Finder archive backfill | Once, then dormant | ~10 years of award history. Makes buyer profiles useful on day one |
| 3 | Companies House + ONS geography + GSS codes | Weekly | Entity resolution foundation |
| 4 | Public Contracts Scotland | Daily | Scottish below-threshold work never reaches FTS |
| 5 | **Framework register (hand-built)** | Manual | Not an ingest. 150–250 rows covering the frameworks that matter to this practice. Highest-value asset in the system |
| 6 | **Framework positions (hand-entered)** | Manual | What the practice is actually on. Interview the sector leads to build it |
| 7 | SFT Construction Pipeline / NISTA / NI CPD pipelines | 6-monthly | Forward look for Scotland, UK infrastructure and NI |
| 8 | planning.data.gov.uk | Daily | Data centre and major-scheme leading indicator |
| 9 | Sell2Wales | Daily | Cheap, clean, completes GB |
| 10 | CDP payment data (over £30k, quarterly) | Quarterly | Framework drawdown analysis. Format still settling — wait for it to stabilise |
| 11 | Ireland eTenders open data | Quarterly | Cross-border, CC-BY, low effort |

Items 1–6 are v1. Note that two of the six are manual data entry, not code. That is the correct ratio for an internal tool and it is the part people underestimate.

Regulatory-cycle tracking (RIIO, AMP8, CP7, CAA price controls) from Appendix B §B.7 belongs at item 12 — high value for aviation, rail and energy leads, and mostly a curated table rather than an ingest.

---

## 8. Features

### Screens

| Screen | Purpose |
|---|---|
| `/` **Dashboard** | My sector, my pursuits, deadlines this fortnight, framework expiries in the next 15 months, new pipeline entries since last visit |
| `/search` | Full search across notices, awards, pipeline. Filters: sector, discipline, buyer, region, value band, stage, deadline |
| `/notice/:ocid` | Full record, documents, buyer link, official source link, "have we bid to this buyer before" panel |
| `/buyer/:id` | Award history, frameworks they use, typical values, procurement cycle, **our relationship and pursuit history**, who here knows them |
| `/supplier/:id` | Competitor profile — wins, sectors, buyers, framework positions |
| `/framework/:id` | Lots, appointed suppliers, expiry, **our position**, call-off activity, re-procurement forecast |
| `/pipeline` | Forward view, 24 months, grouped by sector and expected date |
| `/frameworks/ours` | The practice's framework positions. Expiry countdown, renewal owner, utilisation |
| `/pursuits` | Live pursuit board with stage, owner, deadline, bid/no-bid status |
| `/pursuits/:id` | Single pursuit — decision log, documents, outcome, loss reason |
| `/map` | MapLibre view of notices, awards and planning consents. Filter by sector |
| `/admin/merge` | Entity resolution review queue |
| `/admin/health` | Ingest run status, last successful watermark per source, error log |

`/admin/health` is not optional. The failure mode for an internal data tool is silent staleness — it keeps working, the data quietly stops updating, and someone finds out three months later when they miss a deadline. Put last-updated timestamps on every screen, and make a stale source visually obvious.

### Core features

**Framework expiry alerting.** Derived from award dates plus framework duration. Alert the named owner at 15, 12 and 6 months before expiry. This is the single feature most likely to justify the whole project, because a missed framework renewal costs the practice years of work.

**Relevance routing.** Every ingested notice is scored against sector and discipline and routed to the relevant sector lead — not scored against a generic profile. With eight sectors and known leads, this is a lookup, not machine learning. Resist the urge to over-engineer it.

**"Have we seen this before" panel.** On every notice and buyer page: prior pursuits, outcomes, fee levels, who led. This is the institutional memory feature and it is the reason people will use the tool rather than Glenigan.

**Weekly digest.** One email per sector lead, Monday morning, sent from a GitHub Action via Supabase Edge Function or an SMTP provider. New notices in their sector, upcoming deadlines, framework expiries, pipeline changes. Digest, not instant alerts — instant alerts get filtered to a folder nobody opens.

**Win/loss capture.** A short form at pursuit close: outcome, fee, winner if known, loss reason, whether feedback was received. Two minutes to fill in. Chase it, because the dataset is worthless with 40% completion and genuinely powerful at 90%.

### Design direction

Internal tools get a pass on marketing polish and no pass at all on clarity. Dense, calm, fast. Tables are fine — architects read schedules. One typeface, tight palette, generous spacing, no dashboard-chrome. It should look like something made by the practice, which means it should probably borrow the practice's own type and colour without becoming a brand exercise.

Mobile matters for one thing only: reading a notice from the Monday digest on a phone. Make that path excellent and don't bother making the pursuit board responsive.

---

## 9. Security and governance

| Concern | Approach |
|---|---|
| **Authentication** | Supabase Auth restricted to the practice email domain. Use SSO if the practice runs Entra ID and it's available on your plan; magic link is an acceptable v1 |
| **Authorisation** | RLS policies by role: `reader`, `contributor`, `lead`, `admin`. Commercially sensitive pursuit fields restricted to `lead` and above |
| **Public app shell** | Documented and accepted: the Pages bundle contains no data. All content is fetched post-authentication under RLS |
| **Personal data** | OCDS records contain named buyer contacts. UK GDPR applies. Document the lawful basis, add a retention rule, and don't build a contact-scraping feature. This is the highest-risk area in the whole build |
| **Practice-confidential data** | Fee levels and loss reasons are commercially sensitive. Restricted RLS, no export for non-leads, audit column on writes |
| **Secrets** | GitHub Actions secrets and Supabase vault. Service-role key never leaves the Actions runner |
| **Backups** | Supabase Pro daily backups plus a weekly `pg_dump` artefact from an Action, retained 90 days |
| **IT sign-off** | Get it before you build, not after. Data classification, hosting location, DPIA if the practice's process requires one |

Two things to raise with IT and legal early, because they are the ones that can stop the project late: the public Pages shell, and the storage of buyer contact details.

---

## 10. Build plan

| Phase | Duration | Deliverable |
|---|---|---|
| **0. Sanction** | 1–2 weeks | Written sign-off on ownership, IT/data approval, named business owner who isn't you |
| **1. Spike** | 2 weeks | Ingest 30 days of FTS into Supabase from a GitHub Action. Look at the real data before designing anything else |
| **2. Foundation** | 4–6 weeks | Full schema, FTS + Contracts Finder backfill + PCS, entity resolution, admin health screen |
| **3. Read-only app** | 4 weeks | Search, notice, buyer, supplier, framework pages. Show it to three sector leads |
| **4. Practice layer** | 4–6 weeks | Framework register and positions, pursuits, relationships, win/loss. This is where the value is — don't rush it |
| **5. Alerting** | 2 weeks | Weekly digest, framework expiry alerts, saved searches |
| **6. Rollout** | 2 weeks | Sector-by-sector onboarding, not a big-bang launch. Populate framework positions with each lead as you go |
| **7. Extend** | Ongoing | Pipeline sources, planning data, payment data, regulatory cycles |

Roughly 5–6 months part-time to end of phase 5. Phase 4 is the phase that gets cut under pressure and is the phase that makes the tool worth having.

---

## 11. Risks

| Risk | Mitigation |
|---|---|
| **Bus factor of one** | The defining risk for internal tools. Written runbook in `/docs`, a second person with repo and Supabase access from month one, and no undocumented manual steps. If you can't go on holiday without the data going stale, it isn't finished |
| **Silent staleness** | Health screen, last-updated stamps on every page, and a failure notification from the Actions workflow to a channel someone reads |
| **Adoption failure** | Onboard sector by sector with the lead sitting next to you populating their own framework positions. People use tools they helped build. A launch email to 500 people achieves nothing |
| **Incomplete win/loss data** | Make the close form short, make it part of the existing bid process, and report completion rate to the board monthly |
| **Government platform churn** | Adapter per source, raw payloads stored verbatim and never mutated, everything re-derivable |
| **Scope creep into a product** | If someone suggests selling it, that's a separate conversation with legal and a different architecture. Don't let it quietly influence v1 decisions |
| **It duplicates something already bought** | Audit existing subscriptions before phase 1. If the practice already pays for Stotles, the pitch changes from "replace" to "add the internal layer nothing external can provide" |
| **GitHub Actions scheduling drift** | Watermark-based idempotent ingest, as described in §5 |

---

## 12. What to do first

1. **Ask what the practice already pays for.** Glenigan, Barbour ABI, Stotles, Tenders Direct. This changes the business case and possibly the scope.
2. **Get ownership in writing.** Built on practice time, for the practice, as a practice asset — with a named business owner other than you.
3. **Interview three sector leads for an hour each.** Ask what they actually miss, what they track in spreadsheets now, and which framework renewal keeps them up at night. The answers will reorder this specification, and they should.
4. **Spike the FTS ingest.** Two weeks, one Action, one table. Real data will tell you more about the entity-resolution problem than any amount of further planning.
5. **Start the framework register on day one.** It's a spreadsheet until it's a table, it takes months to build properly, and it's the asset that makes the tool irreplaceable.

The order matters. Steps 1–3 are conversations, not code, and they are the ones that decide whether this gets used or quietly abandoned after six months of good engineering.
