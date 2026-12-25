'use client'
import { useState, useTransition } from 'react'
import { Pencil } from 'lucide-react'
import { saveCustomer } from '@/app/actions'

export function EditCustomer({ id, name, phone, gstin }: { id: number; name: string; phone: string; gstin: string }) {
  const [open, setOpen] = useState(false)
  const [f, setF] = useState({ name, phone, gstin })
  const [err, setErr] = useState('')
  const [pending, start] = useTransition()
  if (!open) return <button className="btn btn-sm" onClick={() => setOpen(true)}><Pencil className="size-3.5" />Edit</button>
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/45 p-4" onClick={() => setOpen(false)}>
      <form role="dialog" aria-modal="true" aria-label="Edit customer" className="card rise w-full max-w-sm space-y-3 p-5" onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => { e.preventDefault(); start(async () => { const r = await saveCustomer(id, f); if (r.ok) setOpen(false); else setErr(r.error) }) }}>
        <h2 className="display text-xl font-semibold">Edit customer</h2>
        <label className="block text-[13px] font-medium">Name<input autoFocus value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} className="input mt-1" /></label>
        <label className="block text-[13px] font-medium">Mobile, for reminders<input value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} inputMode="tel" className="input num mt-1" placeholder="98220 12345" /></label>
        <label className="block text-[13px] font-medium">GSTIN <span className="font-normal text-muted">optional</span><input value={f.gstin} onChange={(e) => setF({ ...f, gstin: e.target.value.toUpperCase() })} maxLength={15} className="input num mt-1" /></label>
        {err && <p role="alert" className="text-[13px] text-bahi">{err}</p>}
        <div className="flex gap-2"><button className="btn btn-primary" disabled={pending}>{pending ? 'Saving…' : 'Save'}</button><button type="button" className="btn btn-ghost" onClick={() => setOpen(false)}>Cancel</button></div>
      </form>
    </div>
  )
}
