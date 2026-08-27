# Edge Functions

Empty in v1 by design. Everything privileged runs in GitHub Actions (longer
timeouts, proper Python environment, version-controlled workflows — spec §5),
and the digest goes out over SMTP from the `digest-email` workflow.

Add an Edge Function here when something needs a *request/response* privileged
endpoint the SPA can call — e.g. an email-send webhook, or an export endpoint
with server-side role checks. Deploy with `supabase functions deploy <name>`
and record it in the runbook.
