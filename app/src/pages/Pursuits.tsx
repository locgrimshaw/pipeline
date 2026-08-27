import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { date, sectorLabel } from '../lib/format'
import { supabase } from '../lib/supabase'
import { useQuery } from '../lib/useQuery'

interface Pursuit {
  id: string; name: string; sector: string | null; stage: string
  bid_no_bid: string | null; outcome: string | null
  lead: { name: string } | null
  procurement: { ocid: string; deadline_at: string | null } | null
}

const STAGES = ['identified', 'qualifying', 'bidding', 'submitted', 'won', 'lost', 'declined', 'withdrawn']
const LIVE = ['identified', 'qualifying', 'bidding', 'submitted']

export default function Pursuits() {
  const { atLeast } = useAuth()
  const [showClosed, setShowClosed] = useState(false)
  const [name, setName] = useState('')

  const pursuits = useQuery<Pursuit[]>(() =>
    supabase.from('pursuit')
      .select('id, name, sector, stage, bid_no_bid, outcome, lead:person!pursuit_lead_person_id_fkey(name), procurement(ocid, deadline_at)')
      .in('stage', showClosed ? STAGES : LIVE)
      .order('updated_at', { ascending: false })
      .limit(200) as never, [showClosed])

  async function addPursuit(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) return
    const { error } = await supabase.from('pursuit').insert({ name: name.trim() })
    if (error) alert(error.message)
    else {
      setName('')
      window.location.reload()
    }
  }

  return (
    <>
      <h1>Pursuits</h1>
      <div className="filters">
        <label>
          <input type="checkbox" checked={showClosed} onChange={(e) => setShowClosed(e.target.checked)} />
          {' '}include closed
        </label>
        {atLeast('contributor') && (
          <form onSubmit={addPursuit} style={{ display: 'flex', gap: '0.5rem', marginLeft: 'auto' }}>
            <input type="text" placeholder="New pursuit name" value={name} onChange={(e) => setName(e.target.value)} />
            <button type="submit">Add</button>
          </form>
        )}
      </div>
      {pursuits.error && <p className="error">{pursuits.error}</p>}
      <table>
        <thead><tr><th>Pursuit</th><th>Sector</th><th>Stage</th><th>Bid/No-bid</th><th>Deadline</th><th>Owner</th><th>Outcome</th></tr></thead>
        <tbody>
          {(pursuits.data ?? []).map((p) => (
            <tr key={p.id}>
              <td><Link to={`/pursuits/${p.id}`}>{p.name}</Link></td>
              <td>{p.sector ? <span className="tag">{sectorLabel(p.sector)}</span> : '—'}</td>
              <td><span className={`tag ${p.stage === 'won' ? 'ok' : p.stage === 'lost' ? 'alert' : ''}`}>{p.stage}</span></td>
              <td>{p.bid_no_bid ?? '—'}</td>
              <td>{date(p.procurement?.deadline_at)}</td>
              <td>{p.lead?.name ?? '—'}</td>
              <td>{p.outcome ?? '—'}</td>
            </tr>
          ))}
          {pursuits.data?.length === 0 && <tr><td colSpan={7} className="muted">No pursuits recorded.</td></tr>}
        </tbody>
      </table>
    </>
  )
}
