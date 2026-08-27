# Security and governance

Write-up for IT sign-off, per spec §9. The two items to raise with IT and
legal **early** are the public Pages shell and the storage of buyer contact
details.

## The public app shell (raise with IT)

GitHub Pages sites below Enterprise Cloud access control are publicly
reachable, even from a private repo. This is accepted and designed for:

- The deployed bundle contains **no data**: no client names, no framework
  rows, no seeded content. It is an empty shell that authenticates against
  Supabase and fetches everything at runtime.
- The Supabase **anon key is designed to be public**. It grants nothing by
  itself; every table has RLS enabled and every policy requires an
  authenticated session. Row-level security is what protects the data.
- Supabase Auth is restricted to the practice email domain (configure under
  Authentication → Providers → Email; SSO via Entra ID when available on
  plan). `index.html` carries `noindex, nofollow`.
- If the practice has GitHub Enterprise Cloud, enable Pages access control
  and this concern largely goes away.

Verification for IT: open the Pages URL logged out, view source, confirm the
bundle contains only application code and the anon key; confirm any direct
PostgREST request with the anon key alone returns zero rows.

## Secrets

| Secret | Lives in | Reaches |
|---|---|---|
| Service-role DB URL (`SUPABASE_DB_URL`) | GitHub Actions secrets | Actions runners only — never the SPA |
| SMTP credentials | GitHub Actions secrets | digest workflow only |
| Anon key | Repository **variable** (public by design) | SPA bundle |

## Data classification

| Class | Examples | Controls |
|---|---|---|
| Public | Notices, awards, frameworks, planning applications | Authenticated read |
| Practice-internal | Pursuit names/stages, framework positions, relationships | Authenticated read, contributor+ write, audit columns |
| Practice-confidential | Fee bids, loss reasons, bid/no-bid rationale | `pursuit_commercial`: lead+ only, audit columns, no export path for non-leads |

## Personal data (raise with legal — highest-risk area)

OCDS payloads in `raw_release` can contain named buyer contacts (names, work
emails, phone numbers). UK GDPR applies. Before rollout:

1. Document the lawful basis (legitimate interest assessment for processing
   public-register contact data for business development).
2. Add a retention rule: raw releases older than the retention period are the
   candidate for the first pg_cron cleanup job; canonical tables carry no
   contact fields by design.
3. **No contact-scraping features.** The schema deliberately has no
   buyer-contact table; `relationship` records the practice's own people, not
   scraped contacts.
4. Run the practice's DPIA process if it has one.
5. Practice staff rows in `person` are employee data — covered by the
   existing staff privacy notice; keep to name, work email, studio, role.

## Backups

Supabase Pro daily backups, plus a weekly `pg_dump` artifact from the
`backup` workflow retained 90 days. Restore procedure in the runbook —
rehearse it once before rollout.

## Sign-off checklist (phase 0 — before real data goes in)

- [ ] Ownership stated in writing: built on practice time as a practice asset
- [ ] Named business owner who isn't the author
- [ ] IT approval of the public-shell pattern (this document)
- [ ] Legal/DPO review of buyer-contact storage and retention
- [ ] Second person holds GitHub admin + Supabase access
