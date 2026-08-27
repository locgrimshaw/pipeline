import { Link } from 'react-router-dom'
import { date } from '../lib/format'
import { supabase } from '../lib/supabase'
import { useQuery } from '../lib/useQuery'

interface Row {
  id: string; framework_id: string; framework_name: string; lot_number: string | null
  status: string; our_role: string | null; effective_expiry: string | null
  days_to_expiry: number | null; lead_name: string | null
}

// The practice's framework positions — "the single most valuable table here"
// (spec §6). Rows are entered via Supabase or an admin, interviewed out of
// the sector leads during rollout.
export default function OurFrameworks() {
  const rows = useQuery<Row[]>(() =>
    supabase.from('v_framework_expiry').select('*')
      .order('days_to_expiry', { ascending: true, nullsFirst: false }))

  return (
    <>
      <h1>Our frameworks</h1>
      {rows.error && <p className="error">{rows.error}</p>}
      <table>
        <thead><tr><th>Framework</th><th>Lot</th><th>Status</th><th>Role</th><th>Expires</th><th className="num">Days left</th><th>Renewal owner</th></tr></thead>
        <tbody>
          {(rows.data ?? []).map((r) => (
            <tr key={r.id}>
              <td><Link to={`/framework/${r.framework_id}`}>{r.framework_name}</Link></td>
              <td>{r.lot_number ?? 'all'}</td>
              <td><span className={`tag ${r.status === 'appointed' ? 'ok' : ''}`}>{r.status}</span></td>
              <td>{r.our_role ?? '—'}</td>
              <td>{date(r.effective_expiry)}</td>
              <td className="num">
                {r.days_to_expiry == null ? '—'
                  : r.days_to_expiry <= 180 ? <span className="tag alert">{r.days_to_expiry}</span>
                  : r.days_to_expiry}
              </td>
              <td>{r.lead_name ?? <span className="tag alert">unassigned</span>}</td>
            </tr>
          ))}
          {rows.data?.length === 0 && (
            <tr><td colSpan={7} className="muted">
              The framework register is empty. Start it on day one (spec §12) —
              it takes months to build properly and it is the asset that makes
              the tool irreplaceable.
            </td></tr>
          )}
        </tbody>
      </table>
    </>
  )
}
