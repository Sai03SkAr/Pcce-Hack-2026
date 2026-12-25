'use client'
import { useState, useTransition } from 'react'
import { PackageCheck, Truck } from 'lucide-react'
import { markTransferReceived, markTransferSent } from '@/app/actions'

export type Task = { id: number; item: string; unit: string; qty: number; from_name: string; to_name: string; status: string; asked_by: string }

/** A transfer waiting on someone: send it from this branch, or receive it here. One button moves it to the next step. */
export function TransferButton({ t, label }: { t: Task; label?: boolean }) {
  const [pending, start] = useTransition()
  const [err, setErr] = useState('')
  const sending = t.status === 'requested'
  const go = () => start(async () => {
    const r = await (sending ? markTransferSent(t.id) : markTransferReceived(t.id))
    setErr(r.ok ? '' : r.error)
  })
  return (
    <span className="flex flex-col items-end gap-1">
      <button onClick={go} disabled={pending} className="btn btn-primary btn-sm shrink-0">
        {sending ? <Truck className="size-3.5" /> : <PackageCheck className="size-3.5" />}
        {pending ? 'Saving…' : sending ? (label ? `Sent to ${t.to_name}` : 'Sent') : (label ? `Received at ${t.to_name}` : 'Received')}
      </button>
      {err && <span className="text-[12px] text-bahi">{err}</span>}
    </span>
  )
}

/** Shown at the top of every screen for the branch that has to act, so nobody misses it. */
export function TransferTasks({ tasks }: { tasks: Task[] }) {
  if (!tasks.length) return null
  return (
    <div className="mb-4 space-y-2" role="status">
      {tasks.map((t) => (
        <div key={t.id} className="card rise flex items-center gap-3 border-gold/60 bg-gold-soft/60 p-3.5">
          <span className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-card text-gold">
            {t.status === 'requested' ? <Truck className="size-[18px]" /> : <PackageCheck className="size-[18px]" />}</span>
          <p className="min-w-0 flex-1 text-[13.5px] leading-snug">
            {t.status === 'requested'
              ? <><b className="font-semibold">Send {t.qty} {t.unit} {t.item} to {t.to_name}.</b> <span className="text-ink-2">Asked by {t.asked_by}. Press Sent once it leaves.</span></>
              : <><b className="font-semibold">{t.qty} {t.unit} {t.item} is coming from {t.from_name}.</b> <span className="text-ink-2">Press Received when it arrives.</span></>}
          </p>
          <TransferButton t={t} />
        </div>
      ))}
    </div>
  )
}
