# Source register

Working register of ingested sources. The commercial business plan's
Appendices A and B remain the underlying data-source register of record
(spec header note); this file tracks what is implemented here and the
endpoint details that need verification in the phase-1 spike.

Every adapter reads its base URL from an environment variable so an endpoint
change is a one-line workflow edit, not a code change. Raw payloads are stored
verbatim in `raw_release` and never mutated — everything canonical is
re-derivable (spec §11, platform churn).

| # | Source | Module | Cadence | Base URL env | Status |
|---|---|---|---|---|---|
| 1 | Find a Tender (OCDS) | `ingest/sources/fts.py` | 3-hourly | `FTS_BASE_URL` | **Verify in spike**: pagination shape (`links.next`), `updatedFrom` format |
| 2 | Contracts Finder archive | `ingest/sources/contracts_finder.py` | once, manual | `CF_BASE_URL` | **Verify in spike**: OCDS search endpoint + response envelope (`results[].releases[]`) |
| 3 | Companies House / ONS geography / GSS | *(not yet implemented)* | weekly | — | Planned: entity-resolution enrichment (spec §7 item 3) |
| 4 | Public Contracts Scotland | `ingest/sources/pcs.py` | daily | `PCS_BASE_URL` | **Verify in spike**: parameter names (`dateFrom`, `outputType`) |
| 5 | Framework register | hand-built table `framework` | manual | — | Highest-value asset; start day one |
| 6 | Framework positions | hand-entered `framework_position` | manual | — | Interview sector leads |
| 7 | SFT / NISTA / NI CPD pipelines | *(not yet implemented)* | 6-monthly | — | Planned (spec §7 item 7); lands in `pipeline_entry` |
| 8 | planning.data.gov.uk | `ingest/sources/planning.py` | daily | `PLANNING_BASE_URL` | **Verify in spike**: entity API filter params, dataset name, field names |
| 9 | Sell2Wales | `ingest/sources/sell2wales.py` | daily | `S2W_BASE_URL` | Same platform as PCS; verify together |
| 10 | CDP payment data | *(not implemented)* | quarterly | — | Deliberately deferred — format still settling (spec §7) |
| 11 | Ireland eTenders | *(not implemented)* | quarterly | — | Deferred |
| 12 | Regulatory cycles (RIIO, AMP8, CP7, CAA) | *(not implemented)* | manual | — | Curated table, not an ingest |

## s.93 pipeline notices

FTS publishes UK4 pipeline notices as OCDS releases tagged `planning`. The
shared parser flags these `is_pipeline = true` on `procurement` **and** writes
a `pipeline_entry` row with `source = 'fts_s93'`, so the forward-pipeline view
needs no separate feed.

## Verification protocol (phase-1 spike)

For each "verify in spike" row: run the adapter against the live API with a
short window, diff the stored `raw_release.payload` against the parser's
assumptions (tags, party identifiers, value envelopes, pagination), and fix
the adapter — not the raw data. Record the confirmed endpoint and any quirks
in this file.
