import Link from 'next/link'
import { Wordmark } from './Logo'

export function LegalPage({ title, intro, sections, support }: { title: string; intro: string; sections: [string, string[]][]; support: string }) {
  return (
    <main className="mx-auto max-w-2xl px-5 py-10">
      <Link href="/login" aria-label="Pedhi"><Wordmark /></Link>
      <h1 className="display mt-8 text-[32px] font-semibold leading-tight">{title}</h1>
      <p className="mt-2 text-[15px] text-ink-2">{intro}</p>
      {sections.map(([h, ps]) => (
        <section key={h} className="mt-6"><h2 className="text-[17px] font-semibold">{h}</h2>{ps.map((p) => <p key={p} className="mt-1.5 text-[14.5px] leading-relaxed text-ink-2">{p}</p>)}</section>))}
      <section className="mt-6"><h2 className="text-[17px] font-semibold">Contact</h2><p className="mt-1.5 text-[14.5px] text-ink-2">{support ? `Call or WhatsApp ${support}.` : 'Use “Tell us what to improve” inside Pedhi.'}</p></section>
      <p className="mt-8 border-t border-line pt-4 text-[13px] text-muted">In force from 26 December 2026. <Link href="/privacy" className="text-bahi">Privacy</Link> · <Link href="/terms" className="text-bahi">Terms</Link></p>
    </main>
  )
}
