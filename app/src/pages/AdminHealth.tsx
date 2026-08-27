import { ago } from '../lib/format'
import { supabase } from '../lib/supabase'
import { useQuery } from '../lib/useQuery'

interface Health {
  source: string; last_run_at: string | null; last_success_at: string | null
  watermark: string | null; latest_status: string | null; latest_error: string | null
}
interface Run {
  id: string; source: string; started_at: string; finished_at: string | null
  status: string; records_seen: number; records_written: number; error: string | null
}

// Expected maximum staleness per source before it turns red (hours).
const EXPECTED: Record<string, number> = {
  fts: 8, pcs: 30, sell2wales: 30, planning: 30, contracts_finder: 24 * 400,
}

// Not optional (spec §8): the failure mode for an internal data tool is
// silent staleness.
export default function AdminHealth() {
  const health = useQuery<Health[]>(() =>
    supabase.from('v_ingest_health').select('*').order('source'))

  const runs = useQuery<Run[]>(() =>
    supabase.from('ingest_run').select('*').order('started_at', { ascending: false }).limit(30))

  function stale(h: Health): boolean {
    if (!h.last_success_at) return true
    const hours = (Date.now() - new Date(h.last_success_at).getTime()) / 36e5
    return hours > (EXPECTED[h.source] ?? 48)
  }

  return (
    <>
      <h1>Ingest health</h1>
      {health.error && <p className="error">{health.error}</p>}
      <table>
        <thead><tr><th>Source</th><th>Status</th><th>Last success</th><th>Watermark</th><th>Last error</th></tr></thead>
        <tbody>
          {(health.data ?? []).map((h) => (
            <tr key={h.source}>
              <td>{h.source}</td>
              <td>
                {stale(h)
                  ? <span className="tag alert">stale</span>
                  : h.latest_status === 'failure'
                    ? <span className="tag alert">last run failed</span>
                    : <span className="tag ok">{h.latest_status ?? 'ok'}</span>}
              </td>
              <td>{ago(h.last_success_at)}</td>
              <td className="faint">{h.watermark ? new Date(h.watermark).toISOString() : '—'}</td>
              <td className="faint" style={{ maxWidth: '24rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {h.latest_error ?? ''}
              </td>
            </tr>
          ))}
          {health.data?.length === 0 && <tr><td colSpan={5} className="muted">No ingest runs recorded yet.</td></tr>}
        </tbody>
      </table>

      <h2>Recent runs</h2>
      <table>
        <thead><tr><th>Source</th><th>Started</th><th>Status</th><th className="num">Seen</th><th className="num">Written</th></tr></thead>
        <tbody>
          {(runs.data ?? []).map((r) => (
            <tr key={r.id}>
              <td>{r.source}</td>
              <td>{ago(r.started_at)}</td>
              <td><span className={`tag ${r.status === 'success' ? 'ok' : r.status === 'failure' ? 'alert' : ''}`}>{r.status}</span></td>
              <td className="num">{r.records_seen}</td>
              <td className="num">{r.records_written}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  )
}
