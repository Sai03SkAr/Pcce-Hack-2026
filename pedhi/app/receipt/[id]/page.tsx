import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { one, q } from '@/lib/db'
import { inr, lineAmount, rate } from '@/lib/format'
import { getUser } from '@/lib/session'
import { PrintNow } from './PrintNow'

export const metadata: Metadata = { title: 'Receipt' }

/** The same bill for a roll printer. The paper is 80 or 58 mm wide; the printer leaves a few millimetres at each side. */
export default async function Receipt({ params, searchParams }: PageProps<'/receipt/[id]'>) {
  const u = await getUser()
  const w = (await searchParams).w === '58' ? 58 : 80
  const s = await one<any>(`SELECT s.*, b.name branch, o.name org, o.gstin, o.upi_id, o.state ostate, c.name customer, c.gstin cgstin, c.state cstate, us.name user FROM sales s
    JOIN branches b ON b.id=s.branch_id JOIN orgs o ON o.id=s.org_id LEFT JOIN customers c ON c.id=s.customer_id LEFT JOIN users us ON us.id=s.user_id WHERE s.id=? AND s.org_id=?`, [+(await params).id, u.org_id])
  if (!s || (u.branch_id && u.branch_id !== s.branch_id)) notFound()
  const lines = await q<any>('SELECT si.*, i.name, i.unit, i.hsn, i.gst_rate FROM sale_items si JOIN items i ON i.id=si.item_id WHERE si.sale_id=?', [s.id])
  const inter = s.cstate && s.cstate !== s.ostate
  const Row = ({ l, r, b }: { l: string; r: string; b?: boolean }) => <div className={`flex justify-between gap-2 ${b ? 'text-[1.25em] font-bold' : ''}`}><span>{l}</span><span className="whitespace-nowrap">{r}</span></div>
  return (
    <div className="min-h-dvh bg-neutral-200 py-6 print:min-h-0 print:bg-white print:py-0">
      <style>{`@media print { @page { size: ${w}mm auto; margin: 0 } html, body { background: #fff !important } }`}</style>
      <div className="mx-auto mb-4 flex max-w-sm items-center justify-center gap-2 px-4 text-[13px] text-black print:hidden">
        <PrintNow />
        {[80, 58].map((x) => <Link key={x} href={`/receipt/${s.id}?w=${x}`} className={`rounded-md border border-neutral-400 px-2.5 py-1.5 ${x === w ? 'bg-black text-white' : 'bg-white'}`}>{x} mm</Link>)}
      </div>
      <article className="mx-auto bg-white font-mono leading-snug text-black" style={{ width: `${w}mm`, padding: w === 80 ? '4mm' : '3mm', fontSize: w === 80 ? '11.5px' : '10px' }}>
        <div className="text-center"><h1 className="text-[1.5em] font-bold leading-tight">{s.org}</h1><div>{s.branch}, {s.ostate}</div>{s.gstin && <div>GSTIN {s.gstin}</div>}<div className="mt-1 font-bold">{s.gstin ? 'TAX INVOICE' : 'BILL'}</div></div>
        <div className="my-1.5 border-y border-dashed border-black py-1.5"><Row l={s.invoice_no} r={`${s.day.split('-').reverse().join('/')} ${s.ts.slice(11, 16)}`} />{s.customer && <div>To: {s.customer}</div>}{s.cgstin && <div>GSTIN {s.cgstin}</div>}</div>
        {lines.map((l) => <div key={l.id} className="mb-1"><div className="font-bold">{l.name}</div><Row l={`${l.qty} ${l.unit} x ${rate(l.price)}${s.gstin ? `  ${l.hsn ? `HSN ${l.hsn} ` : ''}${l.gst_rate}%` : ''}`} r={inr(lineAmount(l.qty, l.price))} /></div>)}
        <div className="mt-1.5 border-t border-dashed border-black pt-1.5">
          {s.gstin && <><Row l="Taxable" r={inr(s.total - s.tax)} />{inter ? <Row l="IGST" r={inr(s.tax)} /> : <><Row l="CGST" r={inr(Math.floor(s.tax / 2))} /><Row l="SGST" r={inr(s.tax - Math.floor(s.tax / 2))} /></>}</>}
          <Row l="TOTAL" r={inr(s.total)} b />
          <Row l={s.mode === 'credit' ? 'On udhaar' : `Paid by ${s.mode === 'upi' ? 'UPI' : 'cash'}`} r={s.user?.split(' ')[0] ?? ''} />
        </div>
        <p className="mt-2 text-center">Thank you. Please visit again.</p>
      </article>
    </div>
  )
}
