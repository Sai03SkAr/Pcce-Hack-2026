'use client'
import { useState, useTransition } from 'react'
import { newBranch, saveBusiness } from '@/app/actions'

/** GSTIN prints on every bill; the UPI ID goes into payment reminders and statements. */
export function BusinessDetails({ name, state, gstin, upi, branches }: { name: string; state: string; gstin: string; upi: string; branches: string[] }) {
  const [br, setBr] = useState('')
  const [f, setF] = useState({ gstin, upi })
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [pending, start] = useTransition()
  return (
    <section className="card divide-y divide-line">
    <form className="p-4" onSubmit={(e) => { e.preventDefault(); start(async () => { const r = await saveBusiness(f); setMsg({ ok: r.ok, text: r.ok ? r.message! : r.error }) }) }}>
      <h2 className="font-semibold">{name} <span className="font-normal text-muted">· {state}</span></h2>
      <div className="mt-3 grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto]">
        <label className="text-[12.5px] font-medium text-ink-2">GSTIN, printed on bills<input value={f.gstin} onChange={(e) => setF({ ...f, gstin: e.target.value.toUpperCase() })} maxLength={15} className="input num mt-1" placeholder="30ABCDE1234F1Z5" /></label>
        <label className="text-[12.5px] font-medium text-ink-2">UPI ID, for payment links<input value={f.upi} onChange={(e) => setF({ ...f, upi: e.target.value })} className="input mt-1" placeholder="shop@okhdfcbank" /></label>
        <button className="btn h-[38px]" disabled={pending}>Save</button>
      </div>
      {msg && <p role="status" className={`mt-2 text-[13px] ${msg.ok ? 'text-leaf' : 'text-bahi'}`}>{msg.text}</p>}
    </form>
    <form className="p-4" onSubmit={(e) => { e.preventDefault(); start(async () => { const r = await newBranch(br); setMsg({ ok: r.ok, text: r.ok ? r.message! : r.error }); if (r.ok) setBr('') }) }}>
      <p className="text-[13px] text-ink-2"><b className="font-semibold text-ink">Branches</b> {branches.join(' · ')}</p>
      <div className="mt-2 flex gap-2"><input value={br} onChange={(e) => setBr(e.target.value)} className="input max-w-xs" placeholder="New branch name" aria-label="New branch name" /><button className="btn h-[38px]" disabled={pending || br.trim().length < 2}>Add branch</button></div>
    </form>
    </section>
  )
}
