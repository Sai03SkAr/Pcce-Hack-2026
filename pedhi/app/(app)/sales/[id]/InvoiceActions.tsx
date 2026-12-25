'use client'
import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { MessageCircle, Printer, ReceiptText, Undo2 } from 'lucide-react'
import { cancelSale } from '@/app/actions'

export function InvoiceActions({ id, canUndo, share }: { id: number; canUndo: boolean; share: string }) {
  const [pending, start] = useTransition()
  const [err, setErr] = useState('')
  const router = useRouter()
  return (
    <div className="flex flex-wrap items-center gap-2">
      {err && <span className="text-[13px] text-bahi">{err}</span>}
      {canUndo && <button className="btn btn-sm" disabled={pending} onClick={() => confirm('Cancel this bill and return the stock? It stays on record as cancelled.') && start(async () => {
        const r = await cancelSale(id)
        if (r.ok) router.push('/sales'); else setErr(r.error)
      })}><Undo2 className="size-4" />Cancel bill</button>}
      <a className="btn btn-sm btn-primary" href={share} target="_blank" rel="noreferrer"><MessageCircle className="size-4" />Send on WhatsApp</a>
      <a className="btn btn-sm" href={`/receipt/${id}`} target="_blank" rel="noreferrer"><ReceiptText className="size-4" />Receipt</a>
      <button className="btn btn-sm" onClick={() => window.print()}><Printer className="size-4" />Print</button>
    </div>
  )
}
