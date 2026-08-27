import { Link, useParams } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { date, money, sectorLabel } from '../lib/format'
import { supabase } from '../lib/supabase'
import { useQuery } from '../lib/useQuery'

interface Org { id: string; canonical_name: string; org_type: string | null; region_itl3: string | null }
interface NoticeRow { id: string; ocid: string; title: string; stage: string; published_at: string | null; deadline_at: string | null; value_max: number | null }
interface History { pursuit_id: string; name: string; stage: string; bid_no_bid: string | null; outcome: string | null; outcome_date: string | null; lead_name: string | null }
interface Rel { id: string; strength: string | null; last_contact: string | null; notes: string | null; person: { name: string } | null }

export default function Buyer() {
  const { id } = useParams()
  const { atLeast } = useAuth()

  const org = useQuery<Org>(() =>
    supabase.from('organisation').select('id, canonical_name, org_type, region_itl3').eq('id', id!).maybeSingle<Org>(), [id])

  const notices = useQuery<NoticeRow[]>(() =>
    supabase.from('procurement')
      .select('id, ocid, title, stage, published_at, deadline_at, value_max')
      .eq('buyer_id', id!).order('published_at', { ascending: false }).limit(50), [id])

  const history = useQuery<History[]>(() =>
    supabase.from('v_buyer_pursuit_history').select('*').eq('buyer_id', id!).limit(50), [id])

  const relationships = useQuery<Rel[]>(() =>
    supabase.from('relationship')
      .select('id, strength, last_contact, notes, person(name)')
      .eq('organisation_id', id!) as never, [id])

  if (org.loading) return <p className="muted">Loading…</p>
  if (!org.data) return <p className="muted">Organisation not found.</p>

  return (
    <>
      <h1>{org.data.canonical_name}</h1>
      <p className="muted">{org.data.org_type ?? 'organisation'}{org.data.region_itl3 ? ` · ${org.data.region_itl3}` : ''}</p>

      <h2>Who here knows them</h2>
      {relationships.data?.length === 0 && (
        <p className="muted">No relationships recorded.{atLeast('contributor') ? ' Add one from the pursuit page.' : ''}</p>
      )}
      {(relationships.data?.length ?? 0) > 0 && (
        <table>
          <thead><tr><th>Person</th><th>Strength</th><th>Last contact</th><th>Notes</th></tr></thead>
          <tbody>
            {relationships.data!.map((r) => (
              <tr key={r.id}>
                <td>{r.person?.name ?? '—'}</td>
                <td>{r.strength ? <span className={`tag ${r.strength === 'strong' ? 'ok' : ''}`}>{r.strength}</span> : '—'}</td>
                <td>{date(r.last_contact)}</td>
                <td className="muted">{r.notes ?? ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <h2>Our pursuit history</h2>
      {history.data?.length === 0 && <p className="muted">No prior pursuits with this buyer.</p>}
      {(history.data?.length ?? 0) > 0 && (
        <table>
          <thead><tr><th>Pursuit</th><th>Bid/No-bid</th><th>Stage</th><th>Outcome</th><th>When</th><th>Led by</th></tr></thead>
          <tbody>
            {history.data!.map((h) => (
              <tr key={h.pursuit_id}>
                <td><Link to={`/pursuits/${h.pursuit_id}`}>{h.name}</Link></td>
                <td>{h.bid_no_bid ?? '—'}</td>
                <td><span className="tag">{h.stage}</span></td>
                <td>{h.outcome ?? '—'}</td>
                <td>{date(h.outcome_date)}</td>
                <td>{h.lead_name ?? '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <h2>Procurement activity</h2>
      <table>
        <thead><tr><th>Notice</th><th>Stage</th><th>Published</th><th>Deadline</th><th className="num">Value</th></tr></thead>
        <tbody>
          {(notices.data ?? []).map((n) => (
            <tr key={n.id}>
              <td><Link to={`/notice/${encodeURIComponent(n.ocid)}`}>{n.title ?? n.ocid}</Link></td>
              <td><span className="tag">{sectorLabel(n.stage)}</span></td>
              <td>{date(n.published_at)}</td>
              <td>{date(n.deadline_at)}</td>
              <td className="num">{money(n.value_max)}</td>
            </tr>
          ))}
          {notices.data?.length === 0 && <tr><td colSpan={5} className="muted">No notices ingested for this buyer.</td></tr>}
        </tbody>
      </table>
    </>
  )
}
