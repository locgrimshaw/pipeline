import { Link, useParams } from 'react-router-dom'
import { date, money, sectorLabel } from '../lib/format'
import { supabase } from '../lib/supabase'
import { useQuery } from '../lib/useQuery'

interface Org { id: string; canonical_name: string }
interface AwardRow {
  id: string; value: number | null; awarded_at: string | null
  procurement: { ocid: string; title: string | null; sector: string[]; buyer: { id: string; canonical_name: string } | null } | null
}

export default function Supplier() {
  const { id } = useParams()

  const org = useQuery<Org>(() =>
    supabase.from('organisation').select('id, canonical_name').eq('id', id!).maybeSingle<Org>(), [id])

  const awards = useQuery<AwardRow[]>(() =>
    supabase.from('award')
      .select('id, value, awarded_at, procurement(ocid, title, sector, buyer:organisation!procurement_buyer_id_fkey(id, canonical_name))')
      .eq('supplier_id', id!)
      .order('awarded_at', { ascending: false })
      .limit(100) as never, [id])

  if (org.loading) return <p className="muted">Loading…</p>
  if (!org.data) return <p className="muted">Supplier not found.</p>

  const sectors = new Set<string>()
  awards.data?.forEach((a) => a.procurement?.sector.forEach((s) => sectors.add(s)))

  return (
    <>
      <h1>{org.data.canonical_name}</h1>
      <p>
        <span className="tag">competitor profile</span>
        {[...sectors].map((s) => <span className="tag" key={s}>{sectorLabel(s)}</span>)}
      </p>

      <h2>Awards</h2>
      <table>
        <thead><tr><th>Contract</th><th>Buyer</th><th>Awarded</th><th className="num">Value</th></tr></thead>
        <tbody>
          {(awards.data ?? []).map((a) => (
            <tr key={a.id}>
              <td>{a.procurement
                ? <Link to={`/notice/${encodeURIComponent(a.procurement.ocid)}`}>{a.procurement.title ?? a.procurement.ocid}</Link>
                : '—'}</td>
              <td>{a.procurement?.buyer
                ? <Link to={`/buyer/${a.procurement.buyer.id}`}>{a.procurement.buyer.canonical_name}</Link>
                : '—'}</td>
              <td>{date(a.awarded_at)}</td>
              <td className="num">{money(a.value)}</td>
            </tr>
          ))}
          {awards.data?.length === 0 && <tr><td colSpan={4} className="muted">No awards recorded.</td></tr>}
        </tbody>
      </table>
    </>
  )
}
