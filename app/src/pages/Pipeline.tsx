import { Link } from 'react-router-dom'
import { date, money, sectorLabel } from '../lib/format'
import { supabase } from '../lib/supabase'
import { useQuery } from '../lib/useQuery'

interface Entry {
  id: string; source: string; title: string | null; expected_date: string | null
  estimated_value: number | null; sector: string[]
  buyer: { id: string; canonical_name: string } | null
}

// Forward view, 24 months, grouped by sector and expected date (spec §8).
export default function Pipeline() {
  const entries = useQuery<Entry[]>(() =>
    supabase.from('pipeline_entry')
      .select('id, source, title, expected_date, estimated_value, sector, buyer:organisation!pipeline_entry_buyer_id_fkey(id, canonical_name)')
      .or(`expected_date.is.null,expected_date.lte.${new Date(Date.now() + 730 * 864e5).toISOString().slice(0, 10)}`)
      .order('expected_date', { ascending: true, nullsFirst: false })
      .limit(500) as never)

  const groups = new Map<string, Entry[]>()
  for (const e of entries.data ?? []) {
    const keys = e.sector.length ? e.sector : ['unclassified']
    for (const k of keys) groups.set(k, [...(groups.get(k) ?? []), e])
  }

  return (
    <>
      <h1>Forward pipeline — next 24 months</h1>
      {entries.error && <p className="error">{entries.error}</p>}
      {entries.data?.length === 0 && <p className="muted">No pipeline entries ingested yet.</p>}
      {[...groups.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([sector, rows]) => (
        <section key={sector}>
          <h2>{sectorLabel(sector)}</h2>
          <table>
            <thead><tr><th>Programme / entry</th><th>Buyer</th><th>Expected</th><th className="num">Est. value</th><th>Source</th></tr></thead>
            <tbody>
              {rows.map((e) => (
                <tr key={`${sector}-${e.id}`}>
                  <td>{e.title ?? '—'}</td>
                  <td>{e.buyer ? <Link to={`/buyer/${e.buyer.id}`}>{e.buyer.canonical_name}</Link> : '—'}</td>
                  <td>{date(e.expected_date)}</td>
                  <td className="num">{money(e.estimated_value)}</td>
                  <td className="faint">{e.source}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ))}
    </>
  )
}
