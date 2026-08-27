import { Link } from 'react-router-dom'
import { ago, date, money, sectorLabel } from '../lib/format'
import { supabase } from '../lib/supabase'
import { useQuery } from '../lib/useQuery'

interface Deadline { id: string; ocid: string; title: string; deadline_at: string; sector: string[]; value_max: number | null }
interface Expiry { id: string; framework_name: string; lot_number: string | null; effective_expiry: string; days_to_expiry: number; lead_name: string | null; framework_id: string }
interface SectorRow { sector: string; open_notices: number; pipeline_entries: number; new_this_week: number }
interface Health { source: string; last_success_at: string | null }

export default function Dashboard() {
  const deadlines = useQuery<Deadline[]>(() =>
    supabase.from('procurement')
      .select('id, ocid, title, deadline_at, sector, value_max')
      .gte('deadline_at', new Date().toISOString())
      .lte('deadline_at', new Date(Date.now() + 14 * 864e5).toISOString())
      .order('deadline_at').limit(15))

  const expiries = useQuery<Expiry[]>(() =>
    supabase.from('v_framework_expiry')
      .select('id, framework_id, framework_name, lot_number, effective_expiry, days_to_expiry, lead_name')
      .not('effective_expiry', 'is', null)
      .lte('days_to_expiry', 460)
      .order('days_to_expiry').limit(10))

  const sectors = useQuery<SectorRow[]>(() =>
    supabase.from('v_sector_summary').select('*').order('sector'))

  const health = useQuery<Health[]>(() =>
    supabase.from('v_ingest_health').select('source, last_success_at'))

  const oldestSuccess = health.data?.length
    ? health.data.reduce<string | null>((min, h) =>
        !h.last_success_at ? min
        : !min || h.last_success_at < min ? h.last_success_at : min, null)
    : null

  return (
    <>
      <h1>Dashboard</h1>

      <div className="cards">
        {(sectors.data ?? []).map((s) => (
          <div className="card" key={s.sector}>
            <h3><Link to={`/search?sector=${s.sector}`}>{sectorLabel(s.sector)}</Link></h3>
            <div className="kpi">{s.open_notices}</div>
            <div className="faint">
              open notices · {s.pipeline_entries} pipeline · {s.new_this_week} new this week
            </div>
          </div>
        ))}
      </div>

      <h2>Framework expiries — next 15 months</h2>
      {expiries.error && <p className="error">{expiries.error}</p>}
      <table>
        <thead><tr><th>Framework</th><th>Lot</th><th>Expires</th><th className="num">Days left</th><th>Renewal owner</th></tr></thead>
        <tbody>
          {(expiries.data ?? []).map((e) => (
            <tr key={e.id}>
              <td><Link to={`/framework/${e.framework_id}`}>{e.framework_name}</Link></td>
              <td>{e.lot_number ?? '—'}</td>
              <td>{date(e.effective_expiry)}</td>
              <td className="num">{e.days_to_expiry <= 180
                ? <span className="tag alert">{e.days_to_expiry}</span> : e.days_to_expiry}</td>
              <td>{e.lead_name ?? <span className="tag alert">unassigned</span>}</td>
            </tr>
          ))}
          {expiries.data?.length === 0 && <tr><td colSpan={5} className="muted">Nothing expiring — or the framework register is empty. Populate it first (spec §12).</td></tr>}
        </tbody>
      </table>

      <h2>Deadlines this fortnight</h2>
      <table>
        <thead><tr><th>Notice</th><th>Sectors</th><th>Deadline</th><th className="num">Value</th></tr></thead>
        <tbody>
          {(deadlines.data ?? []).map((d) => (
            <tr key={d.id}>
              <td><Link to={`/notice/${encodeURIComponent(d.ocid)}`}>{d.title}</Link></td>
              <td>{d.sector.map((s) => <span className="tag" key={s}>{sectorLabel(s)}</span>)}</td>
              <td>{date(d.deadline_at)}</td>
              <td className="num">{money(d.value_max)}</td>
            </tr>
          ))}
          {deadlines.data?.length === 0 && <tr><td colSpan={4} className="muted">No deadlines in the next fortnight.</td></tr>}
        </tbody>
      </table>

      <p className="stamp">
        Data last updated: {oldestSuccess
          ? <span className={Date.now() - new Date(oldestSuccess).getTime() > 2 * 864e5 ? 'stale' : ''}>{ago(oldestSuccess)}</span>
          : 'no successful ingest recorded'}
        {' '}· <Link to="/admin/health">source health</Link>
      </p>
    </>
  )
}
