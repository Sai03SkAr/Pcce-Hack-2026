import { notFound } from 'next/navigation'
import { fmtDay, fmtDayLong } from '@/lib/format'
import { allFeedback, isAdmin, pilotShops } from '@/lib/pilot'
import { getUser } from '@/lib/session'

const FACES = ['😣', '🙁', '😐', '🙂', '😍']
const when = (ts: string | null) => (ts ? `${fmtDay(ts.slice(0, 10))}, ${ts.slice(11, 16)}` : 'never')
const wa = (phone: string | null) => (phone ? `https://wa.me/${phone}` : undefined)

/** For the people running Pedhi: which shops are really using it, and what they say. */
export default async function Admin() {
  if (!isAdmin(await getUser())) notFound()
  const [shops, notes] = await Promise.all([pilotShops(), allFeedback()])
  const using = shops.filter((s) => s.days.filter((d) => d.bills).length >= 5).length
  return (
    <div className="space-y-6">
      <div><p className="eyebrow">Only you can see this</p><h1 className="display text-[30px] font-semibold leading-tight">Pilot shops</h1>
        <p className="mt-1 text-[14px] text-ink-2">{shops.length} {shops.length === 1 ? 'shop' : 'shops'}, {using} billing on 5 or more of the last 7 days. Counts only: you can’t see their sales, customers or money here.</p></div>
      <ul className="grid gap-3 lg:grid-cols-2">
        {shops.map((s) => {
          const on = s.days.filter((d) => d.bills).length
          return (
            <li key={s.id} className="card p-4">
              <div className="flex items-start gap-3"><div className="min-w-0 flex-1"><h2 className="truncate font-semibold">{s.name}</h2><p className="text-[12.5px] text-muted">{s.kind} · {s.state} · joined {when(s.since)}</p></div>
                <span className={`chip ${on >= 5 ? 'chip-green' : on ? 'chip-amber' : 'chip-red'}`}>{on} of 7 days</span></div>
              <div className="mt-3 grid grid-cols-7 gap-1.5 text-center">{s.days.map((d) => (
                <div key={d.day} title={fmtDayLong(d.day)}><div className={`num grid h-9 place-items-center rounded-[8px] text-[13px] font-semibold ${d.bills ? 'bg-leaf-soft text-leaf' : 'bg-paper-2 text-muted'}`}>{d.bills}</div><div className="mt-0.5 text-[10.5px] text-muted">{fmtDay(d.day)}</div></div>))}</div>
              <p className="mt-3 text-[13px] text-ink-2">{s.bills} bills in all, last {when(s.last)}. {s.active} of {s.people} people used it this week. {s.branches} {s.branches === 1 ? 'branch' : 'branches'}, {s.items} items.</p>
              <p className="mt-1 text-[13px]">{s.owner} {s.phone && <a className="num font-semibold text-bahi" href={wa(s.phone)} target="_blank" rel="noreferrer">+{s.phone}</a>}</p>
            </li>)
        })}
        {!shops.length && <li className="card p-8 text-center text-muted lg:col-span-2">No shops yet. Send them your address and the invite code.</li>}
      </ul>
      <section className="card p-4"><h2 className="font-semibold">What they say</h2>
        <ul className="mt-2 divide-y divide-line">
          {notes.map((n) => (
            <li key={n.id} className="flex gap-3 py-3"><span className="text-[24px] leading-none">{n.rating ? FACES[n.rating - 1] : '💬'}</span>
              <div className="min-w-0 flex-1"><p className="whitespace-pre-line text-[14px]">{n.text}</p><p className="mt-1 text-[12.5px] text-muted">{n.person} ({n.role}), {n.shop} · {when(n.ts)} · on {n.path} {n.phone && <a className="font-semibold text-bahi" href={wa(n.phone)} target="_blank" rel="noreferrer">Reply</a>}</p></div></li>))}
          {!notes.length && <li className="py-6 text-center text-muted">Nothing yet. Shops send this from “Tell us what to improve” in the menu.</li>}
        </ul></section>
    </div>
  )
}
