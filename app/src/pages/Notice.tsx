import { Link, useParams } from 'react-router-dom'
import { date, money, sectorLabel } from '../lib/format'
import { supabase } from '../lib/supabase'
import { useQuery } from '../lib/useQuery'

interface NoticeRow {
  id: string; ocid: string; source: string; title: string; description: string | null
  status: string | null; stage: string; published_at: string | null; deadline_at: string | null
  value_min: number | null; value_max: number | null; sector: string[]; discipline: string[]
  buyer: { id: string; canonical_name: string } | null
}
interface History { pursuit_id: string; name: string; stage: string; outcome: string | null; outcome_date: string | null; lead_name: string | null }

const SOURCE_LINKS: Record<string, (ocid: string) => string> = {
  fts: (ocid) => `https://www.find-tender.service.gov.uk/Notice/${ocid.split('-').pop()}`,
  contracts_finder: () => 'https://www.contractsfinder.service.gov.uk/',
}

export default function Notice() {
  const { ocid } = useParams()

  const notice = useQuery<NoticeRow>(() =>
    supabase.from('procurement')
      .select('id, ocid, source, title, description, status, stage, published_at, deadline_at, value_min, value_max, sector, discipline, buyer:organisation!procurement_buyer_id_fkey(id, canonical_name)')
      .eq('ocid', ocid!)
      .limit(1)
      .maybeSingle<NoticeRow>(), [ocid])

  const buyerId = notice.data?.buyer?.id
  const history = useQuery<History[]>(() =>
    buyerId
      ? supabase.from('v_buyer_pursuit_history').select('*').eq('buyer_id', buyerId).limit(20)
      : Promise.resolve({ data: [], error: null }), [buyerId])

  if (notice.loading) return <p className="muted">Loading…</p>
  if (notice.error) return <p className="error">{notice.error}</p>
  if (!notice.data) return <p className="muted">Notice not found.</p>
  const n = notice.data

  return (
    <>
      <h1>{n.title ?? n.ocid}</h1>
      <p>
        <span className="tag">{n.stage}</span>
        {n.sector.map((s) => <span className="tag" key={s}>{sectorLabel(s)}</span>)}
        {n.discipline.map((d) => <span className="tag ok" key={d}>{sectorLabel(d)}</span>)}
      </p>

      <dl className="meta">
        <dt>Buyer</dt>
        <dd>{n.buyer ? <Link to={`/buyer/${n.buyer.id}`}>{n.buyer.canonical_name}</Link> : '—'}</dd>
        <dt>Published</dt><dd>{date(n.published_at)}</dd>
        <dt>Deadline</dt><dd>{date(n.deadline_at)}</dd>
        <dt>Value</dt>
        <dd>{n.value_min || n.value_max ? `${money(n.value_min)} – ${money(n.value_max)}` : '—'}</dd>
        <dt>Status</dt><dd>{n.status ?? '—'}</dd>
        <dt>OCID</dt><dd>{n.ocid}</dd>
        <dt>Official source</dt>
        <dd>
          {SOURCE_LINKS[n.source]
            ? <a href={SOURCE_LINKS[n.source](n.ocid)} target="_blank" rel="noreferrer">{n.source} ↗</a>
            : n.source}
        </dd>
      </dl>

      {n.description && (
        <>
          <h2>Description</h2>
          <p style={{ maxWidth: '48rem', whiteSpace: 'pre-wrap' }}>{n.description}</p>
        </>
      )}

      <h2>Have we seen this buyer before?</h2>
      {!buyerId && <p className="muted">No resolved buyer on this notice.</p>}
      {buyerId && history.data?.length === 0 && <p className="muted">No prior pursuits recorded for this buyer.</p>}
      {(history.data?.length ?? 0) > 0 && (
        <table>
          <thead><tr><th>Pursuit</th><th>Stage</th><th>Outcome</th><th>When</th><th>Led by</th></tr></thead>
          <tbody>
            {history.data!.map((h) => (
              <tr key={h.pursuit_id}>
                <td><Link to={`/pursuits/${h.pursuit_id}`}>{h.name}</Link></td>
                <td><span className="tag">{h.stage}</span></td>
                <td>{h.outcome ?? '—'}</td>
                <td>{date(h.outcome_date)}</td>
                <td>{h.lead_name ?? '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  )
}
