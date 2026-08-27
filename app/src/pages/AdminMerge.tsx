import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { useQuery } from '../lib/useQuery'

interface Proposal {
  id: string; similarity: number; status: string
  keep: { id: string; canonical_name: string } | null
  merge: { id: string; canonical_name: string } | null
}

// Entity-resolution review queue (spec §6): pg_trgm proposes, a human decides.
// A 20-minute weekly review keeps the buyer list clean.
export default function AdminMerge() {
  const [busy, setBusy] = useState<string | null>(null)
  const proposals = useQuery<Proposal[]>(() =>
    supabase.from('org_merge_proposal')
      .select('id, similarity, status, keep:organisation!org_merge_proposal_keep_org_id_fkey(id, canonical_name), merge:organisation!org_merge_proposal_merge_org_id_fkey(id, canonical_name)')
      .eq('status', 'proposed')
      .order('similarity', { ascending: false })
      .limit(100) as never)

  async function approve(p: Proposal, swap = false) {
    if (!p.keep || !p.merge) return
    const keep = swap ? p.merge.id : p.keep.id
    const merge = swap ? p.keep.id : p.merge.id
    if (!confirm(`Merge "${swap ? p.keep.canonical_name : p.merge.canonical_name}" into "${swap ? p.merge.canonical_name : p.keep.canonical_name}"?`)) return
    setBusy(p.id)
    const { error } = await supabase.rpc('merge_organisations', { p_keep: keep, p_merge: merge })
    setBusy(null)
    if (error) alert(error.message)
    else proposals.setData(proposals.data!.filter((x) => x.id !== p.id))
  }

  async function reject(p: Proposal) {
    setBusy(p.id)
    const { error } = await supabase.from('org_merge_proposal')
      .update({ status: 'rejected', reviewed_at: new Date().toISOString() })
      .eq('id', p.id)
    setBusy(null)
    if (error) alert(error.message)
    else proposals.setData(proposals.data!.filter((x) => x.id !== p.id))
  }

  return (
    <>
      <h1>Entity merge queue</h1>
      {proposals.error && <p className="error">{proposals.error}</p>}
      <table>
        <thead><tr><th>Keep</th><th>Merge away</th><th className="num">Similarity</th><th /></tr></thead>
        <tbody>
          {(proposals.data ?? []).map((p) => (
            <tr key={p.id}>
              <td>{p.keep?.canonical_name}</td>
              <td>{p.merge?.canonical_name}</td>
              <td className="num">{(p.similarity * 100).toFixed(0)}%</td>
              <td style={{ whiteSpace: 'nowrap' }}>
                <button disabled={busy === p.id} onClick={() => approve(p)}>Merge →</button>{' '}
                <button className="quiet" disabled={busy === p.id} onClick={() => approve(p, true)}>← Merge</button>{' '}
                <button className="quiet" disabled={busy === p.id} onClick={() => reject(p)}>Not the same</button>
              </td>
            </tr>
          ))}
          {proposals.data?.length === 0 && <tr><td colSpan={4} className="muted">Queue is empty — nothing awaiting review.</td></tr>}
        </tbody>
      </table>
    </>
  )
}
