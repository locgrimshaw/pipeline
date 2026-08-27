import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { date, money, SECTORS, sectorLabel } from '../lib/format'
import { supabase } from '../lib/supabase'
import { useQuery } from '../lib/useQuery'

interface Row { id: string; ocid: string; title: string; stage: string; sector: string[]; published_at: string | null; deadline_at: string | null; value_max: number | null }

const PAGE = 50

export default function Search() {
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const sector = params.get('sector') ?? ''
  const stage = params.get('stage') ?? ''
  const [input, setInput] = useState(q)
  const [page, setPage] = useState(0)

  const results = useQuery<Row[]>(() =>
    supabase.rpc('search_procurement', {
      q: q || null,
      p_sector: sector || null,
      p_stage: stage || null,
      p_limit: PAGE,
      p_offset: page * PAGE,
    }), [q, sector, stage, page])

  function set(key: string, value: string) {
    setPage(0)
    setParams((p) => {
      if (value) p.set(key, value)
      else p.delete(key)
      return p
    })
  }

  return (
    <>
      <h1>Search</h1>
      <form className="filters" onSubmit={(e) => { e.preventDefault(); set('q', input) }}>
        <input type="search" placeholder="Search notices, awards, pipeline…"
          value={input} onChange={(e) => setInput(e.target.value)} />
        <select value={sector} onChange={(e) => set('sector', e.target.value)}>
          <option value="">All sectors</option>
          {SECTORS.map((s) => <option key={s} value={s}>{sectorLabel(s)}</option>)}
        </select>
        <select value={stage} onChange={(e) => set('stage', e.target.value)}>
          <option value="">All stages</option>
          <option value="planning">Pipeline / planning</option>
          <option value="tender">Tender</option>
          <option value="award">Award</option>
        </select>
        <button type="submit">Search</button>
      </form>

      {results.error && <p className="error">{results.error}</p>}
      {results.loading && <p className="muted">Searching…</p>}
      <table>
        <thead><tr><th>Title</th><th>Stage</th><th>Sectors</th><th>Published</th><th>Deadline</th><th className="num">Value</th></tr></thead>
        <tbody>
          {(results.data ?? []).map((r) => (
            <tr key={r.id}>
              <td><Link to={`/notice/${encodeURIComponent(r.ocid)}`}>{r.title ?? r.ocid}</Link></td>
              <td><span className="tag">{r.stage}</span></td>
              <td>{r.sector.map((s) => <span className="tag" key={s}>{sectorLabel(s)}</span>)}</td>
              <td>{date(r.published_at)}</td>
              <td>{date(r.deadline_at)}</td>
              <td className="num">{money(r.value_max)}</td>
            </tr>
          ))}
          {!results.loading && results.data?.length === 0 && (
            <tr><td colSpan={6} className="muted">No results.</td></tr>
          )}
        </tbody>
      </table>
      <p className="filters" style={{ marginTop: '1rem' }}>
        <button className="quiet" disabled={page === 0} onClick={() => setPage(page - 1)}>← Previous</button>
        <button className="quiet" disabled={(results.data?.length ?? 0) < PAGE} onClick={() => setPage(page + 1)}>Next →</button>
      </p>
    </>
  )
}
