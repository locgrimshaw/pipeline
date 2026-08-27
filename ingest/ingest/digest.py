"""Weekly digest — one email per sector lead, Monday morning (spec §8).
Digest, not instant alerts. Sent over SMTP; secrets live in Actions secrets.

Env: SMTP_HOST, SMTP_PORT (587), SMTP_USER, SMTP_PASS, DIGEST_FROM,
     APP_URL (link target, e.g. https://practice.github.io/pipeline),
     DIGEST_DRY_RUN=1 to print instead of send."""

import os
import smtplib
from email.message import EmailMessage

from .common.db import connect

APP_URL = os.environ.get("APP_URL", "").rstrip("/")


def _leads(cur):
    cur.execute(
        """
        select id, name, email, sector from person
        where role in ('sector_lead', 'director') and cardinality(sector) > 0
        """
    )
    return cur.fetchall()


def _section(title: str, rows: list[str]) -> str:
    if not rows:
        return ""
    return f"\n{title}\n" + "-" * len(title) + "\n" + "\n".join(rows) + "\n"


def build_digest(cur, lead) -> str | None:
    sectors = lead["sector"]

    cur.execute(
        """
        select title, deadline_at::date as deadline, value_max, ocid
        from procurement
        where sector && %s and not is_pipeline
          and published_at > now() - interval '7 days'
        order by published_at desc limit 25
        """,
        (sectors,),
    )
    new_notices = [
        f"- {r['title']}"
        + (f" (deadline {r['deadline']})" if r["deadline"] else "")
        + (f"\n  {APP_URL}/#/notice/{r['ocid']}" if APP_URL else "")
        for r in cur.fetchall()
    ]

    cur.execute(
        """
        select title, deadline_at::date as deadline, ocid
        from procurement
        where sector && %s and deadline_at between now() and now() + interval '14 days'
        order by deadline_at limit 25
        """,
        (sectors,),
    )
    deadlines = [f"- {r['deadline']}: {r['title']}" for r in cur.fetchall()]

    cur.execute(
        """
        select a.message from alert a
        where a.kind = 'framework_expiry' and a.sent_at is null
          and (a.person_id = %s or a.person_id is null)
        order by a.due_date limit 25
        """,
        (lead["id"],),
    )
    expiries = [f"- {r['message']}" for r in cur.fetchall()]

    cur.execute(
        """
        select title, expected_date, estimated_value from pipeline_entry
        where sector && %s and updated_at > now() - interval '7 days'
        order by expected_date nulls last limit 25
        """,
        (sectors,),
    )
    pipeline = [
        f"- {r['title']}" + (f" (expected {r['expected_date']})" if r["expected_date"] else "")
        for r in cur.fetchall()
    ]

    body = (
        _section("Framework expiries — action needed", expiries)
        + _section("Deadlines in the next fortnight", deadlines)
        + _section(f"New notices this week ({', '.join(sectors)})", new_notices)
        + _section("Pipeline changes", pipeline)
    )
    if not body.strip():
        return None
    footer = f"\n—\nPipeline Tracker{': ' + APP_URL if APP_URL else ''}\n"
    return f"Morning {lead['name'].split()[0]},\n{body}{footer}"


def send(to: str, subject: str, body: str) -> None:
    if os.environ.get("DIGEST_DRY_RUN"):
        print(f"── would send to {to}: {subject}\n{body}\n")
        return
    msg = EmailMessage()
    msg["From"] = os.environ["DIGEST_FROM"]
    msg["To"] = to
    msg["Subject"] = subject
    msg.set_content(body)
    with smtplib.SMTP(os.environ["SMTP_HOST"],
                      int(os.environ.get("SMTP_PORT", "587"))) as smtp:
        smtp.starttls()
        smtp.login(os.environ["SMTP_USER"], os.environ["SMTP_PASS"])
        smtp.send_message(msg)


def run() -> None:
    sent = 0
    with connect() as conn, conn.cursor() as cur:
        for lead in _leads(cur):
            body = build_digest(cur, lead)
            if body is None:
                continue
            send(lead["email"], "Pipeline digest — your sectors this week", body)
            cur.execute(
                """
                update alert set sent_at = now()
                where kind = 'framework_expiry' and sent_at is null
                  and (person_id = %s or person_id is null)
                """,
                (lead["id"],),
            )
            sent += 1
        conn.commit()
    print(f"[digest] sent {sent} digests")
