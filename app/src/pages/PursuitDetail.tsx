import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { date, money, sectorLabel } from '../lib/format'
import { supabase } from '../lib/supabase'
import { useQuery } from '../lib/useQuery'

interface Pursuit {
  id: string; name: string; sector: string | null; stage: string
  bid_no_bid: string | null; decision_date: string | null
  outcome: string | null; outcome_date: string | null; feedback_received: boolean | null
  lead: { name: string } | null
  procurement: { ocid: string; title: string | null; buyer_id: string | null } | null
}
interface Commercial { pursuit_id: string; fee_bid: number | null; decision_rationale: string | null; loss_reason: string | null }

const STAGES = ['identified', 'qualifying', 'bidding', 'submitted', 'won', 'lost', 'declined', 'withdrawn']

export default function PursuitDetail() {
  const { id } = useParams()
  const { atLeast } = useAuth()
  const [saving, setSaving] = useState(false)

  const pursuit = useQuery<Pursuit>(() =>
    supabase.from('pursuit')
      .select('id, name, sector, stage, bid_no_bid, decision_date, outcome, outcome_date, feedback_received, lead:person!pursuit_lead_person_id_fkey(name), procurement(ocid, title, buyer_id)')
      .eq('id', id!).maybeSingle<Pursuit>(), [id])

  // Behind its own RLS: readers get an empty result, not an error.
  const commercial = useQuery<Commercial>(() =>
    supabase.from('pursuit_commercial').select('*').eq('pursuit_id', id!).maybeSingle<Commercial>(), [id])

  async function update(fields: Record<string, unknown>) {
    setSaving(true)
    const { error } = await supabase.from('pursuit').update(fields).eq('id', id!)
    setSaving(false)
    if (error) alert(error.message)
    else pursuit.setData({ ...pursuit.data!, ...fields } as Pursuit)
  }

  // Win/loss close-out form (spec §8): two minutes to fill in.
  async function closeOut(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    setSaving(true)
    const stage = form.get('result') as string
    const { error } = await supabase.from('pursuit').update({
      stage,
      outcome: form.get('outcome') || null,
      outcome_date: new Date().toISOString().slice(0, 10),
      feedback_received: form.get('feedback') === 'on',
    }).eq('id', id!)
    let error2 = null
    if (!error && atLeast('lead')) {
      const { error: e2 } = await supabase.from('pursuit_commercial').upsert({
        pursuit_id: id!,
        fee_bid: form.get('fee_bid') ? Number(form.get('fee_bid')) : null,
        loss_reason: form.get('loss_reason') || null,
      })
      error2 = e2
    }
    setSaving(false)
    if (error || error2) alert((error ?? error2)!.message)
    else window.location.reload()
  }

  if (pursuit.loading) return <p className="muted">Loading…</p>
  if (!pursuit.data) return <p className="muted">Pursuit not found.</p>
  const p = pursuit.data
  const closed = ['won', 'lost', 'declined', 'withdrawn'].includes(p.stage)

  return (
    <>
      <h1>{p.name}</h1>
      <p>
        <span className={`tag ${p.stage === 'won' ? 'ok' : p.stage === 'lost' ? 'alert' : ''}`}>{p.stage}</span>
        {p.sector && <span className="tag">{sectorLabel(p.sector)}</span>}
      </p>

      <dl className="meta">
        <dt>Linked notice</dt>
        <dd>{p.procurement
          ? <Link to={`/notice/${encodeURIComponent(p.procurement.ocid)}`}>{p.procurement.title ?? p.procurement.ocid}</Link>
          : '—'}</dd>
        <dt>Lead</dt><dd>{p.lead?.name ?? '—'}</dd>
        <dt>Bid / no-bid</dt><dd>{p.bid_no_bid ?? 'undecided'}{p.decision_date ? ` (${date(p.decision_date)})` : ''}</dd>
        <dt>Outcome</dt><dd>{p.outcome ?? '—'}{p.outcome_date ? ` (${date(p.outcome_date)})` : ''}</dd>
        <dt>Feedback received</dt><dd>{p.feedback_received == null ? '—' : p.feedback_received ? 'yes' : 'no'}</dd>
      </dl>

      {commercial.data && (
        <>
          <h2>Commercial (lead+ only)</h2>
          <dl className="meta">
            <dt>Fee bid</dt><dd>{money(commercial.data.fee_bid)}</dd>
            <dt>Decision rationale</dt><dd>{commercial.data.decision_rationale ?? '—'}</dd>
            <dt>Loss reason</dt><dd>{commercial.data.loss_reason ?? '—'}</dd>
          </dl>
        </>
      )}

      {atLeast('contributor') && !closed && (
        <>
          <h2>Update stage</h2>
          <p className="filters">
            {STAGES.filter((s) => !['won', 'lost', 'declined', 'withdrawn'].includes(s)).map((s) => (
              <button key={s} className={s === p.stage ? undefined : 'quiet'} disabled={saving || s === p.stage}
                onClick={() => update({ stage: s })}>{s}</button>
            ))}
          </p>

          <h2>Close out</h2>
          <form onSubmit={closeOut} className="card" style={{ maxWidth: '32rem' }}>
            <p>
              <label>Result{' '}
                <select name="result" defaultValue="won">
                  <option value="won">won</option>
                  <option value="lost">lost</option>
                  <option value="declined">declined (no-bid)</option>
                  <option value="withdrawn">withdrawn</option>
                </select>
              </label>
            </p>
            <p><label>Outcome note<br /><input type="text" name="outcome" placeholder="Winner if known, headline reason" style={{ width: '100%' }} /></label></p>
            {atLeast('lead') && (
              <>
                <p><label>Fee bid (£)<br /><input type="number" name="fee_bid" step="any" /></label></p>
                <p><label>Loss reason<br /><input type="text" name="loss_reason" style={{ width: '100%' }} /></label></p>
              </>
            )}
            <p><label><input type="checkbox" name="feedback" /> Feedback received</label></p>
            <button type="submit" disabled={saving}>Record outcome</button>
          </form>
        </>
      )}
    </>
  )
}
