'use client'
import { useState, useTransition } from 'react'
import { saveItem } from '@/app/actions'
import { decimal } from '@/lib/format'
import type { StockRow } from '@/lib/metrics'
import { RATES } from './NewItem'

/** Change what an item sells for, costs, and is called. Applies to every branch. */
export function EditItem({ row }: { row: StockRow }) {
  const [f, setF] = useState({ price: String(row.price), cost: String(row.cost), gst: row.gst_rate, hsn: row.hsn ?? '', aliases: row.aliases })
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [pending, start] = useTransition()
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value })
  return (
    <form className="mt-4 space-y-3" onSubmit={(e) => { e.preventDefault(); start(async () => {
      const r = await saveItem(row.item_id, { price: decimal(f.price, 2), cost: decimal(f.cost, 2), gstRate: +f.gst, hsn: f.hsn, aliases: f.aliases })
      setMsg({ ok: r.ok, text: r.ok ? r.message! : r.error })
    }) }}>
      <div className="grid grid-cols-2 gap-2">
        <label className="block text-[13px] font-medium">Selling price (₹)<input value={f.price} onChange={set('price')} inputMode="decimal" className="input num mt-1" /></label>
        <label className="block text-[13px] font-medium">Buying price (₹)<input value={f.cost} onChange={set('cost')} inputMode="decimal" className="input num mt-1" /></label>
        <label className="block text-[13px] font-medium">GST rate<select value={f.gst} onChange={set('gst')} className="input mt-1">{[...new Set([row.gst_rate, ...RATES])].sort((a, b) => a - b).map((r) => <option key={r} value={r}>{r}%</option>)}</select></label>
        <label className="block text-[13px] font-medium">HSN code<input value={f.hsn} onChange={set('hsn')} inputMode="numeric" maxLength={8} className="input num mt-1" /></label>
      </div>
      <label className="block text-[13px] font-medium">Other names people use<input value={f.aliases} onChange={set('aliases')} className="input mt-1" /></label>
      <button disabled={pending} className="btn btn-primary w-full">{pending ? 'Saving…' : 'Save prices'}</button>
      <p className="text-[12.5px] text-muted">Prices include GST. Same in every branch, from the next bill on. Old bills don’t change.</p>
      {msg && <p role="status" className={`text-[13px] ${msg.ok ? 'text-leaf' : 'text-bahi'}`}>{msg.text}</p>}
    </form>
  )
}
