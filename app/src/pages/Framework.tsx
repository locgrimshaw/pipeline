import { Link, useParams } from 'react-router-dom'
import { date, money } from '../lib/format'
import { supabase } from '../lib/supabase'
import { useQuery } from '../lib/useQuery'

interface FrameworkRow {
  id: string; name: string; reference: string | null; start_date: string | null
  end_date: string | null; max_value: number | null; lot_count: number | null
  call_off_mechanism: string | null; notes: string | null
  operator: { id: string; canonical_name: string } | null
}
interface Position { id: string; lot_number: string | null; status: string; our_role: string | null; expiry_date: string | null; lead: { name: string } | null }
interface AwardRow { id: string; value: number | null; awarded_at: string | null; supplier: { id: string; canonical_name: string } | null }

export default function Framework() {
  const { id } = useParams()

  const fw = useQuery<FrameworkRow>(() =>
    supabase.from('framework')
      .select('id, name, reference, start_date, end_date, max_value, lot_count, call_off_mechanism, notes, operator:organisation!framework_operator_org_id_fkey(id, canonical_name)')
      .eq('id', id!).maybeSingle<FrameworkRow>(), [id])

  const positions = useQuery<Position[]>(() =>
    supabase.from('framework_position')
      .select('id, lot_number, status, our_role, expiry_date, lead:person!framework_position_lead_person_id_fkey(name)')
      .eq('framework_id', id!) as never, [id])

  const awards = useQuery<AwardRow[]>(() =>
    supabase.from('award')
      .select('id, value, awarded_at, supplier:organisation!award_supplier_id_fkey(id, canonical_name)')
      .eq('framework_id', id!)
      .order('awarded_at', { ascending: false }).limit(100) as never, [id])

  if (fw.loading) return <p className="muted">Loading…</p>
  if (!fw.data) return <p className="muted">Framework not found.</p>
  const f = fw.data

  return (
    <>
      <h1>{f.name}</h1>
      <dl className="meta">
        <dt>Operator</dt>
        <dd>{f.operator ? <Link to={`/buyer/${f.operator.id}`}>{f.operator.canonical_name}</Link> : '—'}</dd>
        <dt>Reference</dt><dd>{f.reference ?? '—'}</dd>
        <dt>Runs</dt><dd>{date(f.start_date)} → {date(f.end_date)}</dd>
        <dt>Max value</dt><dd>{money(f.max_value)}</dd>
        <dt>Lots</dt><dd>{f.lot_count ?? '—'}</dd>
        <dt>Call-off</dt><dd>{f.call_off_mechanism ?? '—'}</dd>
      </dl>
      {f.notes && <p style={{ maxWidth: '48rem' }}>{f.notes}</p>}

      <h2>Our position</h2>
      {positions.data?.length === 0 && <p className="muted">The practice holds no recorded position on this framework.</p>}
      {(positions.data?.length ?? 0) > 0 && (
        <table>
          <thead><tr><th>Lot</th><th>Status</th><th>Role</th><th>Expiry</th><th>Renewal owner</th></tr></thead>
          <tbody>
            {positions.data!.map((p) => (
              <tr key={p.id}>
                <td>{p.lot_number ?? 'all'}</td>
                <td><span className={`tag ${p.status === 'appointed' ? 'ok' : ''}`}>{p.status}</span></td>
                <td>{p.our_role ?? '—'}</td>
                <td>{date(p.expiry_date)}</td>
                <td>{p.lead?.name ?? <span className="tag alert">unassigned</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <h2>Call-off activity</h2>
      <table>
        <thead><tr><th>Supplier</th><th>Awarded</th><th className="num">Value</th></tr></thead>
        <tbody>
          {(awards.data ?? []).map((a) => (
            <tr key={a.id}>
              <td>{a.supplier ? <Link to={`/supplier/${a.supplier.id}`}>{a.supplier.canonical_name}</Link> : '—'}</td>
              <td>{date(a.awarded_at)}</td>
              <td className="num">{money(a.value)}</td>
            </tr>
          ))}
          {awards.data?.length === 0 && <tr><td colSpan={3} className="muted">No call-offs linked yet.</td></tr>}
        </tbody>
      </table>
    </>
  )
}
