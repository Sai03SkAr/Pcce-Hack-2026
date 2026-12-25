'use client'
import { usePathname } from 'next/navigation'
import { createPortal } from 'react-dom'
import { useState, useTransition } from 'react'
import { MessageSquareHeart } from 'lucide-react'
import { giveFeedback } from '@/app/actions'

const FACES = ['😣', '🙁', '😐', '🙂', '😍']

/** One tap from every screen, and it records which screen they were on. */
export function Feedback({ support, className = '' }: { support: string; className?: string }) {
  const path = usePathname()
  const [open, setOpen] = useState(false)
  const [rating, setRating] = useState<number | null>(null)
  const [text, setText] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [pending, start] = useTransition()
  const close = () => { setOpen(false); setMsg(null); setRating(null) }
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={`flex w-full items-center gap-2 rounded-[10px] px-2.5 py-2 text-left text-[13.5px] font-medium text-ink-2 hover:bg-paper-2 ${className}`}>
        <MessageSquareHeart className="size-[18px] text-gold" strokeWidth={1.9} />Tell us what to improve</button>
      {open && createPortal( // the sidebar has its own layer, so the box is drawn over the whole page instead
        <div className="fixed inset-0 z-[60] grid place-items-center bg-black/45 p-4" onClick={close}>
          <form role="dialog" aria-modal="true" aria-label="Feedback" className="card rise w-full max-w-sm space-y-3 p-5" onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => { e.preventDefault(); start(async () => { const r = await giveFeedback({ text, rating, path }); setMsg({ ok: r.ok, text: r.ok ? r.message! : r.error }); if (r.ok) setText('') }) }}>
            {msg?.ok ? <><p className="text-[15px] font-semibold">{msg.text}</p><button type="button" className="btn btn-primary" onClick={close}>Done</button></> : <>
              <h2 className="display text-xl font-semibold">How is Pedhi for you?</h2>
              <div className="flex justify-between">{FACES.map((f, i) => (
                <button key={f} type="button" onClick={() => setRating(i + 1)} aria-pressed={rating === i + 1} aria-label={`${i + 1} out of 5`} className={`grid size-12 place-items-center rounded-full text-[26px] transition ${rating === i + 1 ? 'bg-gold-soft ring-2 ring-gold' : 'opacity-60 hover:opacity-100'}`}>{f}</button>))}</div>
              <label className="block text-[13px] font-medium">What was hard, wrong or missing?
                <textarea value={text} onChange={(e) => setText(e.target.value)} rows={4} className="input mt-1" placeholder="English, Hindi or Hinglish, anything goes" /></label>
              {msg && <p role="alert" className="text-[13px] text-bahi">{msg.text}</p>}
              <div className="flex gap-2"><button className="btn btn-primary" disabled={pending || text.trim().length < 3}>{pending ? 'Sending…' : 'Send'}</button><button type="button" className="btn btn-ghost" onClick={close}>Close</button></div>
              {support && <p className="text-[12.5px] text-muted">Urgent? Call or WhatsApp {support}.</p>}
            </>}
          </form>
        </div>, document.body)}
    </>
  )
}
