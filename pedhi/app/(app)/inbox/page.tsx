import { getUser } from '@/lib/session'
import { myNotifications, openTransfers } from '@/lib/transfers'
import { fmtDay } from '@/lib/format'
import { TransferButton } from '@/components/TransferTasks'
import { MarkRead } from './MarkRead'

const fmtTs = (ts: string) => `${fmtDay(ts.slice(0, 10))}, ${ts.slice(11, 16)}`
const STEP = { requested: 'Asked', sent: 'On the way', received: 'Received' } as const

export default async function Inbox() {
  const u = await getUser()
  const [notes, transfers] = await Promise.all([myNotifications(u), openTransfers(u.org_id)])
  // Owner and family can push any step; branch people act from the banner for their own branch.
  const mine = transfers.filter((t) => !u.branch_id || t.from_id === u.branch_id || t.to_id === u.branch_id)
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <MarkRead />
      <div>
        <h1 className="display text-[30px] font-semibold leading-tight">Notifications</h1>
        <p className="mt-1 text-[14px] text-ink-2">What others asked of you, and what happened to what you asked for. The same messages also go to WhatsApp.</p>
      </div>
      {mine.length > 0 && (
        <section className="card p-4">
          <h2 className="font-semibold">Transfers between branches</h2>
          <ul className="mt-2 divide-y divide-line">
            {mine.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center gap-3 py-3 text-[13.5px]">
                <span className="min-w-0 flex-1"><b className="font-semibold">{t.qty} {t.unit} {t.item}</b>: {t.from_name} → {t.to_name}
                  <span className="block text-[12.5px] text-muted">Asked by {t.asked_by} · {fmtTs(t.ts)}</span></span>
                <span className={`chip ${t.status === 'received' ? 'chip-green' : 'chip-amber'}`}>{STEP[t.status]}</span>
                {t.status !== 'received' && !u.branch_id && u.role !== 'ca' && <TransferButton t={t} label />}
              </li>
            ))}
          </ul>
        </section>
      )}
      <section className="card p-2">
        {notes.length === 0 ? <p className="p-4 text-center text-muted">Nothing yet.</p> : (
          <ul className="divide-y divide-line">
            {notes.map((n) => (
              <li key={n.id} className={`flex gap-3 p-3 ${n.read ? '' : 'bg-gold-soft/40'}`}>
                <span className={`mt-1.5 size-2 shrink-0 rounded-full ${n.read ? 'bg-transparent' : 'bg-bahi'}`} />
                <span className="min-w-0 flex-1 whitespace-pre-line text-[13.5px]">{n.text.replace(/\*/g, '')}
                  <span className="mt-0.5 block text-[12px] text-muted">{fmtTs(n.ts)}</span></span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
