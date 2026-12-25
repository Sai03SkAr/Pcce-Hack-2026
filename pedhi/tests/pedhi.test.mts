// Run with: npm test
// The seed plants known stories, so every assertion here has a known right answer.
import assert from 'node:assert/strict'
import { test, before } from 'node:test'
import os from 'node:os'
import path from 'node:path'

process.env.DATABASE_URL = 'file:' + path.join(os.tmpdir(), `pedhi-test-${process.pid}.db`)
delete process.env.ANTHROPIC_API_KEY // tests cover the rule paths; they must not call a model

const { q, one, run } = await import('../lib/db')
const { seed } = await import('../lib/seed')
const { computeInsights } = await import('../lib/insights')
const { receivables, salesSummary, stockStatus, customerLedger } = await import('../lib/metrics')
const { parseMessage, loadCatalogue } = await import('../lib/match')
const { recordSale, undoSale, recordPayment, OpError } = await import('../lib/ops')
const { requestTransfer } = await import('../lib/transfers')
const { userById } = await import('../lib/session')
const { answer } = await import('../lib/chat')
const { handleInbound } = await import('../lib/ingest')
const { today, addDays } = await import('../lib/format')

before(async () => { await seed() })
const itemId = async (name: string) => (await one<any>('SELECT id FROM items WHERE name LIKE ?', [name + '%']))!.id

test('stock always equals the sum of its movements', async () => {
  const bad = await q(`SELECT st.item_id, st.branch_id, st.qty, (SELECT SUM(qty) FROM stock_moves m WHERE m.item_id=st.item_id AND m.branch_id=st.branch_id) moved
                       FROM stock st WHERE st.qty != moved`)
  assert.deepEqual(bad, [])
})

test('insight engine finds every planted story', async () => {
  const ins = await computeInsights(1)
  const by = (key: string) => ins.find((i) => i.key === key)
  const acc = await itemId('ACC Cement')

  const mapusa = by('sales:2')
  assert.ok(mapusa, 'Mapusa sales drop')
  assert.equal(mapusa.severity, 'high')
  assert.deepEqual({ kind: mapusa.action?.kind, ...(mapusa.action as any) }.kind, 'transfer')
  assert.deepEqual([(mapusa.action as any).item_id, (mapusa.action as any).from, (mapusa.action as any).to], [acc, 3, 2])
  assert.ok(!by('sales:1') && !by('sales:3'), 'no false alarm at the healthy branches')

  const overdue = ins.filter((i) => i.type === 'overdue')
  assert.equal(overdue.reduce((s, i) => s + i.impact, 0), 93100 + 50450 + 32700)
  assert.match(by('overdue:2')!.detail_en, /Lobo Contractors.*over limit/)

  assert.equal(by(`dead:1:${await itemId('Asian Paints Apex')}`)!.impact, 61800)
  assert.match(by('cash:3')!.title_en, /short 3 times/)
  assert.match(by('cash:3')!.detail_en, /Tuesday, closed by Santosh Parab/)
  assert.ok(by(`quiet:${(await one<any>(`SELECT id FROM customers WHERE name LIKE 'Colaco%'`))!.id}`), 'quiet customer')
  assert.ok(ins.some((i) => i.type === 'margin_leak' && i.impact === 1500))
  assert.ok(ins.some((i) => i.severity === 'good'))
  assert.equal(ins[0].key, 'sales:2', 'the biggest problem is ranked first')
})

test('udhaar ageing applies payments to the oldest bills first', async () => {
  const r = await receivables({ orgId: 1 })
  const borkar = r.find((c) => c.name.startsWith('Borkar'))!
  assert.deepEqual([borkar.outstanding, borkar.oldest_days, borkar.b31_60], [93100, 49, 93100])
  assert.ok(r.filter((c) => c.oldest_days > 30).length === 3, 'only the three planted customers are overdue')
})

test('a bill moves stock, udhaar and revenue together, and undo reverses it', async () => {
  const meena = (await userById(6))!, T = today()
  const acc = await itemId('ACC Cement')
  const ramesh = (await one<any>(`SELECT id FROM customers WHERE name LIKE 'Ramesh%'`))!.id
  const stockOf = async () => (await one<any>('SELECT qty FROM stock WHERE item_id=? AND branch_id=1', [acc]))!.qty
  const owed = async () => (await receivables({ orgId: 1 })).find((c) => c.customer_id === ramesh)!.outstanding
  const [s0, o0, r0] = [await stockOf(), await owed(), (await salesSummary({ orgId: 1 }, T, T)).revenue]

  const sale = await recordSale(meena, { branchId: 1, customerId: ramesh, mode: 'credit', lines: [{ itemId: acc, qty: 10 }] })
  assert.equal(sale.total, 4100)
  assert.deepEqual([await stockOf(), await owed(), (await salesSummary({ orgId: 1 }, T, T)).revenue], [s0 - 10, o0 + 4100, r0 + 4100])

  await undoSale(meena, sale.id)
  assert.deepEqual([await stockOf(), await owed()], [s0, o0])
})

test('trust rules: branch walls, credit limits, stock limits', async () => {
  const raju = (await userById(4))!, suresh = (await userById(1))!
  const acc = await itemId('ACC Cement'), lobo = (await one<any>(`SELECT id FROM customers WHERE name LIKE 'Lobo%'`))!.id
  await assert.rejects(recordSale(raju, { branchId: 1, mode: 'cash', lines: [{ itemId: acc, qty: 1 }] }), OpError, 'staff cannot bill another branch')
  await assert.rejects(recordSale((await userById(7))!, { branchId: 2, customerId: lobo, mode: 'credit', lines: [{ itemId: await itemId('Teflon'), qty: 1 }] }), /owner's approval/)
  await assert.rejects(recordSale(suresh, { branchId: 2, mode: 'cash', lines: [{ itemId: acc, qty: 1 }] }), /Only 0 bag/, 'cannot sell what is not there')
  await assert.rejects(requestTransfer(raju, acc, 3, 2, 10), OpError, 'staff cannot transfer')
  // staff price overrides are ignored
  const s = await recordSale(raju, { branchId: 3, mode: 'cash', lines: [{ itemId: acc, qty: 1, price: 1 }] })
  assert.equal(s.total, 410)
  await undoSale(raju, s.id)
})

test('a transfer is a hand-off: owner asks, sending branch marks Sent, receiving branch marks Received, owner is told', async () => {
  const { requestTransfer, sendTransfer, receiveTransfer, myTransferTasks, unreadCount, myNotifications } = await import('../lib/transfers')
  const ins = await computeInsights(1)
  const a = ins.find((i) => i.key === 'sales:2')!.action as any
  const suresh = (await userById(1))!, rohan = (await userById(3))!, raju = (await userById(4))! // Rohan runs Mapusa (2), Raju is at Ponda
  assert.equal(raju.branch_id, a.from); assert.equal(rohan.branch_id, a.to)
  const qty = async (b: number) => (await stockStatus({ orgId: 1, branchId: b })).find((r) => r.item_id === a.item_id)!.qty
  const ponda = await qty(a.from)

  await assert.rejects(requestTransfer(raju, a.item_id, a.from, a.to, a.qty), /manager or the owner/)
  const { id } = await requestTransfer(suresh, a.item_id, a.from, a.to, a.qty)
  await assert.rejects(requestTransfer(suresh, a.item_id, a.from, a.to, a.qty), /already asked/, 'one open transfer per item and branch')
  assert.deepEqual((await myTransferTasks(raju)).map((t) => t.id), [id], 'Ponda is told to send it')
  assert.ok((await myNotifications(raju))[0].text.includes(`Please send ${a.qty}`))
  assert.equal(await qty(a.from), ponda, 'nothing moves until it is sent')

  await assert.rejects(receiveTransfer(rohan, id), /hasn't sent it yet/)
  await assert.rejects(sendTransfer(rohan, id), /Only Ponda/)
  await sendTransfer(raju, id)
  assert.equal(await qty(a.from), ponda - a.qty, 'stock leaves Ponda when sent')
  assert.equal(await qty(a.to), 0, 'and is on the road, not yet in Mapusa')
  assert.deepEqual((await myTransferTasks(rohan)).map((t) => t.id), [id], 'Mapusa is told it is coming')

  await assert.rejects(receiveTransfer(raju, id), /Only Mapusa/)
  const before = await unreadCount(suresh)
  await receiveTransfer(rohan, id)
  assert.equal(await qty(a.to), a.qty, 'the stock-out is cleared')
  assert.ok(await unreadCount(suresh) > before)
  assert.match((await myNotifications(suresh))[0].text, /Done: Mapusa received/)
  assert.deepEqual(await myTransferTasks(rohan), [])

  // put it back for the other tests
  const back = await requestTransfer(suresh, a.item_id, a.to, a.from, a.qty)
  await sendTransfer(rohan, back.id); await receiveTransfer(raju, back.id)
  assert.equal(await qty(a.from), ponda)
})

test('message parser reads Hinglish sales and payments', async () => {
  const cat = await loadCatalogue(1)
  const names = (p: any) => p.lines.map((l: any) => `${l.qty} ${l.name}`)
  let p = parseMessage('Ramesh ko 10 bori ACC cement diya udhaar pe', cat)
  assert.deepEqual([p.intent, names(p), p.mode], ['sale', ['10 ACC Cement 53 Grade 50kg'], 'credit'])
  assert.match(cat.customers.find((c) => c.id === p.customerId)!.name, /^Ramesh/)

  p = parseMessage('5 ultratech cement, 20 sariya 12mm and 2 kg nails cash', cat)
  assert.deepEqual(names(p), ['5 UltraTech Cement PPC 50kg', '20 Tata Tiscon TMT 12mm', '2 Nails 2 inch 1kg'])
  assert.equal(p.mode, 'cash')

  p = parseMessage('Kamat ne 15000 jama kiya upi se', cat)
  assert.deepEqual([p.intent, p.amount, p.mode], ['payment', 15000, 'upi'])

  p = parseMessage('led bulb 4 walk in customer gpay', cat)
  assert.deepEqual([names(p), p.mode, p.customerId], [['4 Philips LED Bulb 9W'], 'upi', null])

  assert.equal(parseMessage('aaj kitni sale hui?', cat).intent, 'other')
})

test('a WhatsApp message is shown back first, saved only on YES, and UNDO takes it back', async () => {
  const raju = (await userById(4))!
  const bills = async () => (await salesSummary({ orgId: 1, branchId: 3 }, today(), today())).bills
  const before = await bills()
  const r = await handleInbound(raju, 'Dhavalikar ko 10 bori ACC cement diya udhaar pe')
  assert.equal(r.kind, 'confirm')
  assert.match(r.reply, /Total ₹4,100/)
  assert.equal(await bills(), before, 'nothing is written before YES')
  assert.equal((await handleInbound(raju, 'no')).kind, 'cancel')
  assert.equal(await bills(), before)

  await handleInbound(raju, 'Dhavalikar ko 10 bori ACC cement diya udhaar pe')
  const ok = await handleInbound(raju, 'haan')
  assert.equal(ok.kind, 'sale')
  assert.equal(await bills(), before + 1)
  assert.equal((await handleInbound(raju, 'undo')).kind, 'undo')
  assert.equal(await bills(), before)

  assert.equal((await handleInbound(raju, 'Sawant ne 5000 cash diye')).kind, 'confirm')
  const pay = await handleInbound(raju, 'yes')
  assert.equal(pay.kind, 'payment')
  assert.match(pay.reply, /27,700/)
})

test('new goods on WhatsApp: Pedhi asks before adding the item, then books the stock with its expiry', async () => {
  const rohan = (await userById(3))!, raju = (await userById(4))!
  const ask = await handleInbound(rohan, '20 bag Dalmia cement aaya from Goa Cement Agencies exp 15/02/2027')
  assert.equal(ask.kind, 'confirm')
  assert.match(ask.reply, /Dalmia Cement\* is new/)
  assert.match(ask.reply, /GST 18%/, 'copies tax and unit from a similar cement')
  assert.equal(await one('SELECT id FROM items WHERE name=?', ['Dalmia Cement']), undefined, 'nothing added before YES')

  const added = await handleInbound(rohan, 'YES 395 355')
  assert.match(added.reply, /Added \*Dalmia Cement\*/)
  assert.match(added.reply, /Stock in at Mapusa from Goa Cement Agencies/)
  assert.match(added.reply, /Bill ₹7,100/)
  const it = (await one<any>('SELECT * FROM items WHERE name=?', ['Dalmia Cement']))!
  assert.deepEqual([it.gst_rate, it.unit, it.category, it.price, it.cost], [18, 'bag', 'Cement', 395, 355])

  const saved = await handleInbound(rohan, 'yes')
  assert.equal(saved.kind, 'stock_in')
  assert.equal((await one<any>('SELECT qty FROM stock WHERE item_id=? AND branch_id=2', [it.id]))!.qty, 20)
  assert.equal((await one<any>('SELECT pi.expiry FROM purchase_items pi WHERE pi.item_id=?', [it.id]))!.expiry, '2027-02-15')
  const v = (await one<any>(`SELECT SUM(vl.amount) s, COUNT(*) n FROM vouchers v JOIN voucher_lines vl ON vl.voucher_id=v.id WHERE v.purchase_id=(SELECT purchase_id FROM purchase_items WHERE item_id=?)`, [it.id]))!
  assert.deepEqual([v.s, v.n > 1], [0, true], 'the purchase is a balanced voucher, not a bare stock change')

  const staff = await handleInbound(raju, 'Dhavalikar ko 2 bag Ramco cement udhaar')
  assert.match(staff.reply, /Ramco Cement\* stock list mein nahi hai/)
})

test('stock plan: expiring lots, reorder by supplier, and items sorted into what sells and what earns', async () => {
  const { expiring, reorderList, itemPerformance, orderMessage } = await import('../lib/stockplan')
  const { parseExpiry } = await import('../lib/match')
  assert.equal(parseExpiry('exp 03/2027'), '2027-03-31')
  assert.equal(parseExpiry('expiry 15-01-27'), '2027-01-15')
  assert.equal(parseExpiry('exp 31/02/2027'), null)

  const soon = await expiring({ orgId: 1 }, 30)
  assert.ok(soon.some((b) => b.name.startsWith('Birla White') && b.branch === 'Ponda' && b.days_left === 6))
  const ins = await computeInsights(1)
  assert.ok(ins.some((i) => i.type === 'expiry' && i.severity === 'high' && /Birla White/.test(i.title_en)))
  const { getBrief } = await import('../lib/brief')
  assert.match((await getBrief((await userById(2))!, { orgId: 1 }, 'en', true)).body, /\*Expiring soon:\* \d+ bag Birla White/, 'the family hears about it every morning')

  const orders = await reorderList({ orgId: 1 })
  assert.ok(orders.length && orders.every((g) => g.lines.every((l) => l.order > 0)))
  assert.match(orderMessage(orders[0], 'Naik Traders'), /please send:[\s\S]*Naik Traders$/)

  const perf = await itemPerformance({ orgId: 1 })
  const sold = perf.filter((p) => p.revenue > 0)
  const lines = (await one<any>('SELECT SUM(si.qty*si.price) v FROM sale_items si JOIN sales x ON x.id=si.sale_id WHERE x.org_id=1 AND x.day >= ?', [addDays(today(), -29)]))!.v
  assert.equal(sold.reduce((s, p) => s + p.revenue, 0), lines, 'every rupee of the last 30 days lands on exactly one item')
  assert.ok(perf.some((p) => p.tag === 'star') && perf.some((p) => p.tag === 'dead'))

  const suresh = (await userById(1))!, raju = (await userById(4))!
  assert.match((await answer(suresh, { orgId: 1 }, 'Kya expire hone wala hai?')).text, /Birla White/)
  assert.match((await answer(suresh, { orgId: 1 }, 'What should I order?')).text, /^Order now/)
  const staff = await answer(raju, { orgId: 1, branchId: 3 }, 'Which items have rising demand?')
  assert.doesNotMatch(JSON.stringify(staff.evidence), /"profit"|"margin_pct"/, 'staff never see profit per item')
})

test('ask: answers match the metrics layer, and staff never see margin', async () => {
  const suresh = (await userById(1))!, raju = (await userById(4))!
  const T = today()
  const a = await answer(suresh, { orgId: 1 }, 'Aaj kitni sale hui?')
  assert.ok(a.text.includes((await salesSummary({ orgId: 1 }, T, T)).revenue.toLocaleString('en-IN')))

  const m = await answer(suresh, { orgId: 1 }, 'Which branch has the lowest margin this week?')
  assert.match(m.text, /Lowest margin/)
  assert.ok(m.evidence[0].result[0].margin_pct !== undefined)

  const s = await answer(raju, { orgId: 1, branchId: 3 }, 'What is our profit this week?')
  assert.match(s.text, /owners/)
  const b = await answer(raju, { orgId: 1, branchId: 3 }, 'compare branches this week')
  assert.equal(b.evidence[0].result.length, 1, 'a branch user only ever gets their own branch')
  assert.equal(b.evidence[0].result[0].margin, undefined)

  const u = await answer(suresh, { orgId: 1 }, 'Lobo ka kitna udhaar baki hai?')
  assert.match(u.text, /50,450/)
  assert.ok(addDays(T, 0) === T)
})

// ---- Books -----------------------------------------------------------------------------------
const B = await import('../lib/books')
const R = await import('../lib/reports')

test('books: every voucher balances, trial balance and balance sheet tie out', async () => {
  const bad = await q(`SELECT voucher_id, SUM(amount) s FROM voucher_lines GROUP BY voucher_id HAVING s != 0`)
  assert.deepEqual(bad, [])
  const tb = await R.trialBalance(1, today())
  assert.equal(tb.debit, tb.credit)
  const bs = await R.balanceSheet(1, today())
  assert.equal(bs.totalAssets, bs.totalLiabilities)
  assert.ok(bs.profit > 0)
  // every bill has exactly one sales voucher for the same amount
  const missing = await q(`SELECT s.id FROM sales s LEFT JOIN vouchers v ON v.sale_id=s.id LEFT JOIN voucher_lines vl ON vl.voucher_id=v.id AND vl.amount > 0
                           GROUP BY s.id HAVING COUNT(DISTINCT v.id) != 1 OR SUM(vl.amount) != s.total`)
  assert.deepEqual(missing, [])
})

test('books: a udhaar bill debits the customer and splits GST; a payment clears it', async () => {
  const meena = (await userById(6))!
  const acc = await itemId('ACC Cement')
  const ramesh = (await one<any>(`SELECT id FROM customers WHERE name LIKE 'Ramesh%'`))!.id
  const s = await recordSale(meena, { branchId: 1, customerId: ramesh, mode: 'credit', lines: [{ itemId: acc, qty: 10 }] })
  const lines = await q<any>(`SELECT l.name, vl.amount FROM vouchers v JOIN voucher_lines vl ON vl.voucher_id=v.id JOIN ledgers l ON l.id=vl.ledger_id WHERE v.sale_id=? ORDER BY vl.amount DESC, l.name`, [s.id])
  // ₹4,100 at 18% GST: taxable 3,475, tax 625 → CGST 312 + SGST 313
  assert.deepEqual(lines.map((l) => [l.name, l.amount]), [['Ramesh Gaonkar Contractor', 4100], ['Output CGST', -312], ['Output SGST', -313], ['Sales @18%', -3475]])
  await undoSale(meena, s.id)
  assert.equal((await q('SELECT 1 FROM vouchers WHERE sale_id=?', [s.id])).length, 0)
})

test('books: inter-state customer pays IGST', async () => {
  const vishal = (await userById(7))!
  const gauns = (await one<any>(`SELECT id FROM customers WHERE name LIKE 'Gauns%'`))!.id
  const s = await recordSale(vishal, { branchId: 2, customerId: gauns, mode: 'cash', lines: [{ itemId: await itemId('Teflon'), qty: 10 }] })
  const names = (await q<any>(`SELECT l.name FROM vouchers v JOIN voucher_lines vl ON vl.voucher_id=v.id JOIN ledgers l ON l.id=vl.ledger_id WHERE v.sale_id=?`, [s.id])).map((r) => r.name)
  assert.ok(names.includes('Output IGST') && !names.includes('Output CGST'))
  await undoSale(vishal, s.id)
})

test('books: purchase, supplier payment, expense, contra and owner money post the right vouchers', async () => {
  const suresh = (await userById(1))!
  const L = await B.ledgerMap(1)
  const hdfc = L.get('HDFC Bank - Current'), cash = L.cash(1)
  const sup = (await one<any>(`SELECT id FROM suppliers WHERE name LIKE 'Goa Cement%'`))!.id
  const acc = await itemId('ACC Cement')
  const before = (await one<any>('SELECT qty FROM stock WHERE item_id=? AND branch_id=1', [acc]))!.qty
  const bal = async (id: number) => (await R.ledgerBalances(1, '2000-01-01', today())).find((b) => b.id === id)!.closing

  const cred0 = await bal(L.supplier(sup))
  await B.recordPurchase(suresh, { branchId: 1, supplierId: sup, billNo: 'T-1', mode: 'credit', lines: [{ itemId: acc, qty: 100, rate: 372 }] })
  assert.equal((await one<any>('SELECT qty FROM stock WHERE item_id=? AND branch_id=1', [acc]))!.qty, before + 100)
  assert.equal(await bal(L.supplier(sup)), cred0 - 37200, 'we owe the supplier the bill amount')

  const h0 = await bal(hdfc)
  await B.paySupplier(suresh, sup, 37200, hdfc)
  assert.equal(await bal(L.supplier(sup)), cred0)
  await B.recordExpense(suresh, { ledgerId: L.get('Telephone & Internet'), amount: 1180, accountId: hdfc, gstRate: 18 })
  const last = await q<any>(`SELECT l.name, vl.amount FROM voucher_lines vl JOIN ledgers l ON l.id=vl.ledger_id WHERE vl.voucher_id=(SELECT MAX(id) FROM vouchers) ORDER BY vl.amount DESC, l.name`)
  assert.deepEqual(last.map((l) => [l.name, l.amount]), [['Telephone & Internet', 1000], ['Input CGST', 90], ['Input SGST', 90], ['HDFC Bank - Current', -1180]])
  const c0 = await bal(cash)
  await B.moveMoney(suresh, cash, hdfc, 10000)
  await B.ownerMoney(suresh, 'take', 5000, hdfc)
  assert.equal(await bal(cash), c0 - 10000)
  assert.equal(await bal(hdfc), h0 - 37200 - 1180 + 10000 - 5000)
  const bs = await R.balanceSheet(1, today())
  assert.equal(bs.totalAssets, bs.totalLiabilities, 'still balanced after new entries')
})

test('books: CA sign-off locks the period; CA cannot enter transactions', async () => {
  const ca = (await userById(8))!, suresh = (await userById(1))!
  const L = await B.ledgerMap(1)
  await assert.rejects(B.moveMoney(ca, L.cash(1), L.get('HDFC Bank - Current'), 100), /CA login/)
  await B.signOff(ca, addDays(today(), -1), 'Reviewed')
  const old = (await one<any>(`SELECT id FROM sales WHERE day=? LIMIT 1`, [addDays(today(), -2)]))!.id
  await assert.rejects(undoSale(suresh, old), /locked/)
  await B.reopen(ca)
})

test('GST summary matches the books', async () => {
  const g = await R.gstSummary(1, today().slice(0, 7))
  assert.equal(g.totals.taxable, g.r3b.out.taxable)
  assert.equal(g.totals.cgst + g.totals.sgst + g.totals.igst, g.r3b.out.cgst + g.r3b.out.sgst + g.r3b.out.igst)
  assert.ok(g.b2b.length > 0 && g.hsn.length > 0)
})

test('Tell Pedhi turns plain sentences into the right Books action', async () => {
  const { parseBookSentence } = await import('../lib/bookParse')
  const L = await B.ledgerMap(1)
  const hdfc = L.get('HDFC Bank - Current')
  const e = await parseBookSentence(1, 'HDFC se 4,500 bijli ka bill bhara') as any
  assert.deepEqual([e.action, e.amount, e.accountId, e.ledgerId], ['expense', 4500, hdfc, L.get('Electricity')])
  const m = await parseBookSentence(1, '50000 cash HDFC mein jama kiya') as any
  assert.deepEqual([m.action, m.amount, m.toId], ['move', 50000, hdfc])
  assert.ok(L.rows.find((r) => r.id === m.fromId)!.grp === 'Cash-in-Hand')
  const p = await parseBookSentence(1, 'Goa Cement se 200 bag ACC cement liya udhaar') as any
  assert.deepEqual([p.action, p.mode, p.lines[0].qty, p.lines[0].rate], ['purchase', 'credit', 200, 372])
  const s = await parseBookSentence(1, 'Paid Konkan Steel 1,20,000 from HDFC') as any
  assert.deepEqual([s.action, s.amount, s.accountId], ['supplier', 120000, hdfc])
  assert.equal((await parseBookSentence(1, 'Ghar ke liye 10000 cash liye') as any).action, 'owner')
  assert.equal((await parseBookSentence(1, 'hello there') as any).action, 'unknown')
})

test('help guide retrieves the right article in English and Hinglish', async () => {
  const { retrieve, helpAnswer } = await import('../lib/help')
  const top = (q: string) => retrieve(q)[0]?.doc.id
  assert.equal(top('How do I record rent?'), 'expense')
  assert.equal(top('Cash bank mein jama kaise karu?'), 'contra')
  assert.equal(top('How do I send books to my CA?'), 'ca')
  assert.equal(top('GST return kab bharna hai?'), 'gst')
  assert.equal(top('can staff see profit'), 'roles')
  assert.equal(retrieve('weather in goa').length, 0)
  const a = await helpAnswer('Cash bank mein jama kaise karu?', '/books')
  assert.match(a.text, /Moved money/)
  assert.equal(a.sources[0].href, '/books/new?a=move')
})

test('customers: staff add cash-only customers, GSTIN sets the state, duplicates refused', async () => {
  const raju = (await userById(4))!, suresh = (await userById(1))!
  const c = await B.addCustomer(raju, { name: 'Pai Constructions', phone: '98220 12345', creditLimit: 90000 })
  assert.deepEqual([c.branch_id, c.credit_limit], [3, 0], 'staff: own branch, no udhaar until the family allows it')
  assert.ok((await B.ledgerMap(1)).rows.some((l) => l.customer_id === c.id && l.grp === 'Sundry Debtors'))
  await assert.rejects(B.addCustomer(suresh, { name: 'pai constructions', branchId: 1 }), /already exists/)
  await assert.rejects(B.addCustomer(suresh, { name: 'X Traders', branchId: 1, gstin: '30ABC' }), /GSTIN/)
  const k = await B.addCustomer(suresh, { name: 'Belgaum Hardware', branchId: 1, creditLimit: 40000, gstin: '29AAKFB1234C1Z5' })
  assert.equal((await one<any>('SELECT state FROM customers WHERE id=?', [k.id]))!.state, 'Karnataka')
  // a new udhaar customer can be billed straight away and gets IGST
  const s = await recordSale(suresh, { branchId: 1, customerId: k.id, mode: 'credit', lines: [{ itemId: await itemId('Teflon'), qty: 5 }] })
  const names = (await q<any>(`SELECT l.name FROM vouchers v JOIN voucher_lines vl ON vl.voucher_id=v.id JOIN ledgers l ON l.id=vl.ledger_id WHERE v.sale_id=?`, [s.id])).map((r) => r.name)
  assert.ok(names.includes('Output IGST') && names.includes('Belgaum Hardware'))
  await assert.rejects(B.setCreditTerms(raju, c.id, 5000, 15), /family or a manager/)
  await B.setCreditTerms(suresh, c.id, 5000, 15)
  await undoSale(suresh, s.id)
})

test('items: new items start at zero stock and are billable after a purchase', async () => {
  const suresh = (await userById(1))!, raju = (await userById(4))!
  await assert.rejects(B.addItem(raju, { name: 'Test Item', gstRate: 18, cost: 10, price: 12 }), /family or a manager/)
  await assert.rejects(B.addItem(suresh, { name: 'Bad Rate', gstRate: 15, cost: 10, price: 12 }), /GST rate/)
  await assert.rejects(B.addItem(suresh, { name: 'Upside Down', gstRate: 18, cost: 20, price: 12 }), /higher than the selling/)
  const it = await B.addItem(suresh, { name: 'Asian Paints Apex 10L White', category: 'Paint', unit: 'bucket', hsn: '3209', gstRate: 18, cost: 2700, price: 3150, aliases: 'safed apex' })
  const stock = await q<any>('SELECT qty FROM stock WHERE item_id=?', [it.id])
  assert.deepEqual(stock.map((r) => r.qty), [0, 0, 0])
  await assert.rejects(recordSale(suresh, { branchId: 1, mode: 'cash', lines: [{ itemId: it.id, qty: 1 }] }), /Only 0/)
  const sup = (await one<any>(`SELECT id FROM suppliers WHERE name LIKE 'Asian Paints%'`))!.id
  await B.recordPurchase(suresh, { branchId: 1, supplierId: sup, mode: 'credit', lines: [{ itemId: it.id, qty: 4, rate: 2700 }] })
  const s = await recordSale(suresh, { branchId: 1, mode: 'cash', lines: [{ itemId: it.id, qty: 1 }] })
  assert.equal(s.total, 3150)
  assert.equal(parseMessage('2 safed apex cash', await loadCatalogue(1)).lines[0].itemId, it.id, 'staff can bill it by its other name')
})

test('day close: a shortage is booked, flagged, and the books still balance', async () => {
  const santosh = (await userById(5))!
  const exp = (await B.expectedCash(1, 3))!.expected
  await assert.rejects(B.closeDay(santosh, 1, exp), /only close Ponda/)
  const r = await B.closeDay(santosh, 3, exp - 2500, 'counted twice')
  assert.deepEqual([r.expected, r.diff], [exp, -2500])
  assert.equal((await B.expectedCash(1, 3))!.expected, exp - 2500, 'the cash box in the books now matches the drawer')
  await assert.rejects(B.closeDay(santosh, 3, 100), /already closed/)
  const bs = await R.balanceSheet(1, today())
  assert.equal(bs.totalAssets, bs.totalLiabilities)
  const cash = (await computeInsights(1)).find((i) => i.key === 'cash:3')!
  assert.match(cash.title_en, /short 4 times/)
})

test('help guide covers the new screens', async () => {
  const { retrieve } = await import('../lib/help')
  const top = (q: string) => retrieve(q)[0]?.doc.id
  assert.equal(top('How do I add a new customer?'), 'newcustomer')
  assert.equal(top('naya item kaise add kare'), 'newitem')
  assert.equal(top('Cash kam nikla toh kya karu?'), 'closing')
})

test('udhaar from the books: old balance, money given, charge, discount and write-off', async () => {
  const suresh = (await userById(1))!, meena = (await userById(6))!
  const ramesh = (await one<any>(`SELECT id FROM customers WHERE name LIKE 'Ramesh%'`))!.id
  const owed = async () => (await receivables({ orgId: 1 })).find((c) => c.customer_id === ramesh)!
  const before = (await owed()).outstanding
  await B.setOpeningBalance(suresh, { customerId: ramesh }, 12000, addDays(today(), -70))
  assert.equal((await owed()).outstanding, before + 12000)
  // a customer who only has old dues: they age from the date they were owed
  const fresh = await B.addCustomer(suresh, { name: 'Purana Khata Traders', branchId: 1, creditLimit: 20000 })
  await B.setOpeningBalance(suresh, { customerId: fresh.id }, 9000, addDays(today(), -70))
  const f = (await receivables({ orgId: 1 })).find((c) => c.customer_id === fresh.id)!
  assert.deepEqual([f.outstanding, f.overdue, f.oldest_days], [9000, 9000, 70])
  let bs = await R.balanceSheet(1, today())
  assert.equal(bs.totalAssets, bs.totalLiabilities, 'capital takes the other side of old balances')
  const hdfc = (await B.ledgerMap(1)).get('HDFC Bank - Current')
  await B.udhaarEntry(meena, ramesh, 'gave_money', 3000, hdfc, 'advance for labour')
  await B.udhaarEntry(meena, ramesh, 'charge', 800, undefined, 'tempo to site')
  await assert.rejects(B.udhaarEntry(meena, ramesh, 'discount', 500), /family or a manager/)
  await B.udhaarEntry(suresh, ramesh, 'discount', 500, undefined, 'round off')
  assert.equal((await owed()).outstanding, before + 12000 + 3000 + 800 - 500)
  const kh = await customerLedger(1, ramesh)
  assert.deepEqual([kh[0].type, kh[0].amount], ['Opening', 12000], 'the khata starts with the old balance')
  assert.equal(kh.at(-1)!.balance, before + 12000 + 3000 + 800 - 500)
  const sup = (await one<any>(`SELECT id FROM suppliers WHERE name LIKE 'Konkan%'`))!.id
  await B.setOpeningBalance(suresh, { supplierId: sup }, 25000)
  bs = await R.balanceSheet(1, today())
  assert.equal(bs.totalAssets, bs.totalLiabilities)
  await B.setOpeningBalance(suresh, { customerId: ramesh }, 0)
  await B.setOpeningBalance(suresh, { supplierId: sup }, 0)
})

test('statement link: private token, only that customer', async () => {
  const suresh = (await userById(1))!
  const id = (await one<any>(`SELECT id FROM customers WHERE name LIKE 'Kamat%'`))!.id
  const t1 = await B.shareToken(suresh, id)
  assert.match(t1, /^[a-f0-9]{40}$/)
  assert.equal(await B.shareToken(suresh, id), t1, 'same link until renewed')
  const t2 = await B.shareToken(suresh, id, true)
  assert.notEqual(t1, t2)
  assert.equal((await one<any>('SELECT id FROM customers WHERE share_token=?', [t1])), undefined, 'the old link stops working')
})

test('returns: credit note puts stock back, cuts udhaar and GST; debit note sends stock out', async () => {
  const suresh = (await userById(1))!, meena = (await userById(6))!
  const acc = await itemId('ACC Cement'), dsouza = (await one<any>(`SELECT id FROM customers WHERE name LIKE 'D''Souza%'`))!.id
  const stockOf = async () => (await one<any>('SELECT qty FROM stock WHERE item_id=? AND branch_id=1', [acc]))!.qty
  const owed = async () => (await receivables({ orgId: 1 })).find((c) => c.customer_id === dsouza)!.outstanding
  const g0 = await R.gstSummary(1, today().slice(0, 7))
  const s = await recordSale(meena, { branchId: 1, customerId: dsouza, mode: 'credit', lines: [{ itemId: acc, qty: 10 }] })
  const [st, ow] = [await stockOf(), await owed()]
  await assert.rejects(B.returnSale(meena, s.id, [{ itemId: acc, qty: 11 }], 'account'), /Only 10/)
  await B.returnSale(meena, s.id, [{ itemId: acc, qty: 4 }], 'account', 'damaged')
  assert.deepEqual([await stockOf(), await owed()], [st + 4, ow - 1640])
  await assert.rejects(undoSale(meena, s.id), /returned on this bill/)
  const g = await R.gstSummary(1, today().slice(0, 7))
  assert.equal(g.totals.taxable, g.r3b.out.taxable, 'GSTR-1 still matches the books after a return')
  assert.equal(g.totals.taxable - g0.totals.taxable, 3475 - 1390, '6 bags net of GST stay sold')
  assert.equal(g.cdnr.length, g0.cdnr.length + 1, 'registered customer: shows as a credit note')
  const sup = (await one<any>(`SELECT id FROM suppliers WHERE name LIKE 'Goa Cement%'`))!.id
  const before = await stockOf()
  await B.returnPurchase(suresh, { branchId: 1, supplierId: sup, lines: [{ itemId: acc, qty: 5, rate: 372 }], note: 'torn bags' })
  assert.equal(await stockOf(), before - 5)
  const bs = await R.balanceSheet(1, today())
  assert.equal(bs.totalAssets, bs.totalLiabilities)
  const tb = await R.trialBalance(1, today())
  assert.equal(tb.debit, tb.credit)
})

test('advanced entries: new ledgers, balanced journals, cash/bank filed as Payment or Receipt', async () => {
  const suresh = (await userById(1))!, raju = (await userById(4))!, ca = (await userById(8))!
  await assert.rejects(B.createLedger(raju, 'Car loan - HDFC', 'Loans (Liability)'), /family or your CA/)
  const loan = await B.createLedger(suresh, 'Business loan - SBI', 'Loans (Liability)')
  const L = await B.ledgerMap(1)
  const hdfc = L.get('HDFC Bank - Current')
  await assert.rejects(B.postJournal(suresh, { day: today(), narration: 'x', lines: [{ ledgerId: hdfc, dr: 100, cr: 0 }, { ledgerId: loan.id, dr: 0, cr: 90 }] }), /must be equal/)
  const v1 = await B.postJournal(suresh, { day: today(), narration: 'Loan received', lines: [{ ledgerId: hdfc, dr: 500000, cr: 0 }, { ledgerId: loan.id, dr: 0, cr: 500000 }] })
  assert.match(v1.number, /^RCT-/, 'money into the bank is a Receipt')
  const v2 = await B.postJournal(ca, { day: today(), narration: 'Depreciation on computer', lines: [{ ledgerId: L.get('Depreciation'), dr: 4000, cr: 0 }, { ledgerId: L.get('Computers & Equipment'), dr: 0, cr: 4000 }] })
  assert.match(v2.number, /^JRN-/, 'the CA can post adjustments')
  const bs = await R.balanceSheet(1, today())
  assert.equal(bs.totalAssets, bs.totalLiabilities)
  assert.ok(bs.liabilities.some((g) => g.grp === 'Loans (Liability)' && g.total === 500000))
})

test('branch P&L adds up to the whole business (plus common costs)', async () => {
  const from = await R.booksFrom(1), to = today()
  const all = await R.profitLoss(1, from, to)
  const parts = await Promise.all([1, 2, 3].map((b) => R.profitLoss(1, from, to, b)))
  assert.equal(parts.reduce((s, p) => s + p.totals.sales, 0), all.totals.sales)
  // every branch voucher is in exactly one branch; head-office vouchers (no branch) are the common costs
  // stock is valued per branch, so per-branch rounding can differ from the whole by a few rupees
  assert.ok(Math.abs(parts.reduce((s, p) => s + p.gross, 0) - all.gross) <= 46)
  assert.ok(Math.abs(parts.reduce((s, p) => s + p.net, 0) - parts[0].common + all.totals.incomes - parts.reduce((s, p) => s + p.totals.incomes, 0) - all.net) <= 46)
})

test('bank reconciliation: unmatched entries explain the gap', async () => {
  const hdfc = (await B.ledgerMap(1)).get('HDFC Bank - Current')
  const r = (await R.bankReco(1, hdfc, today()))!
  assert.ok(r.open.length > 0, 'recent entries are not in the bank yet')
  assert.equal(r.bank, r.books - r.pendingIn + r.pendingOut)
  await run('UPDATE voucher_lines SET bank_date=? WHERE id IN (' + r.open.map((x) => x.id).join(',') + ')', [today()])
  const after = (await R.bankReco(1, hdfc, today()))!
  assert.deepEqual([after.open.length, after.bank], [0, after.books])
})

test('customer import brings old udhaar from a khata export', async () => {
  const suresh = (await userById(1))!
  const I = await import('../lib/importer')
  const text = 'Customer Name,Mobile Number,Net Balance (₹),GST No,Credit Days\nImport Test Builders,9822012399,"18,500",,30\nRamesh Gaonkar Contractor,,2000,,\nBad Phone Co,12345,100,,'
  const rows = I.parseTable(text)
  const m = I.guessCustomerMapping(rows[0])
  assert.deepEqual([m.name, m.phone, m.balance, m.gstin, m.days], [0, 1, 2, 3, 4])
  const p = await I.previewCustomers(1, rows, m)
  assert.deepEqual(p.map((r) => [r.name, r.balance, r.match !== null, r.problem]), [
    ['Import Test Builders', 18500, false, null], ['Ramesh Gaonkar Contractor', 2000, true, null], ['Bad Phone Co', 100, false, 'Mobile number looks wrong']])
  const res = await I.commitCustomers(suresh, 2, p)
  assert.deepEqual(res, { created: 1, updated: 1, skipped: 1 })
  const c = (await receivables({ orgId: 1 })).find((x) => x.name === 'Import Test Builders')!
  assert.deepEqual([c.outstanding, c.branch_id], [18500, 2])
  const bs = await R.balanceSheet(1, today())
  assert.equal(bs.totalAssets, bs.totalLiabilities)
  await B.setOpeningBalance(suresh, { customerId: (await one<any>(`SELECT id FROM customers WHERE name LIKE 'Ramesh%'`))!.id }, 0)
})

test('automatic reminders go to overdue customers once per cycle', async () => {
  const suresh = (await userById(1))!
  const Rm = await import('../lib/reminders')
  await Rm.saveReminderSettings(suresh, true, 0, 7)
  const first = await Rm.runReminders(1, suresh)
  assert.ok(first.some((r) => r.name.startsWith('Borkar')) && first.every((r) => r.text.includes('upi://pay')))
  assert.equal((await Rm.runReminders(1, suresh)).length, 0, 'not again until the cycle comes round')
  await Rm.saveReminderSettings(suresh, false, 0, 7)
})

test('help guide covers khata and Tally features', async () => {
  const { retrieve } = await import('../lib/help')
  const top = (q: string) => retrieve(q)[0]?.doc.id
  assert.equal(top('Purana udhaar kaise daalu?'), 'oldbalance')
  assert.equal(top('How do I send a customer their khata?'), 'statement')
  assert.equal(top('customer returned goods'), 'returns')
  assert.equal(top('How do I record a loan?'), 'advanced')
  assert.equal(top('Bank reconciliation kaise kare?'), 'bankreco')
  assert.equal(top('backup kaise le'), 'backup')
  assert.equal(top('kaunsa maal expire hone wala hai'), 'expiry')
  assert.equal(top('what should I order from the supplier'), 'stockplan')
  assert.equal(top('naya maal aaya whatsapp pe kaise daale'), 'stockin')
})

test('sign-in: each person has their own hashed password, and the cookie cannot be edited into someone else', async () => {
  const { checkPassword, signSession, readSession, hashPassword } = await import('../lib/auth')
  const { demoPassword } = await import('../lib/seed')
  const rows = await q<any>('SELECT id, name, pass_hash, phone FROM users ORDER BY id')
  assert.ok(rows.every((r) => r.pass_hash.startsWith('scrypt$') && !r.pass_hash.includes(demoPassword(r.name))), 'stored hashed, never as text')
  assert.ok(checkPassword(demoPassword('Suresh Naik'), rows[0].pass_hash))
  assert.ok(!checkPassword(demoPassword('Raju Gawde'), rows[0].pass_hash), "another person's password doesn't open the owner")
  assert.ok(!checkPassword('', rows[0].pass_hash) && !checkPassword('x', null))
  assert.ok(checkPassword('new-secret', hashPassword('new-secret')))

  const t = await signSession(4)
  assert.equal(await readSession(t), 4)
  assert.equal(await readSession('1.' + t.split('.')[1]), null, 'changing the id breaks the signature')
  assert.equal(await readSession('1'), null, 'a bare id is refused')
  assert.equal(rows[0].phone, '919322106240', 'the demo WhatsApp number belongs to the owner')
})

test('7 am brief: goes to the owner and family on WhatsApp, once a day', async () => {
  const { sendMorningBriefs } = await import('../lib/morning')
  assert.deepEqual(await sendMorningBriefs(), [], 'nothing is sent while WhatsApp is not set up')
  const env = { ...process.env }, realFetch = globalThis.fetch
  const sent: string[] = []
  process.env.WHATSAPP_TOKEN = 'test'; process.env.WHATSAPP_PHONE_NUMBER_ID = 'test'
  globalThis.fetch = (async (_u: any, init: any) => { sent.push(JSON.parse(init.body).to); return new Response('{}', { status: 200 }) }) as any
  try {
    const first = await sendMorningBriefs()
    assert.deepEqual(first.map((r) => r.name).sort(), ['Anita Naik', 'Suresh Naik'])
    assert.ok(sent.includes('919322106240'), 'the owner gets it on the demo number')
    assert.deepEqual(await sendMorningBriefs(), [], 'a second run the same day sends nothing')
  } finally { process.env = env; globalThis.fetch = realFetch }
})

test('a new business sets itself up: own branches, owner login, chart of accounts, starter items, and nothing shared with the demo', async () => {
  const { createBusiness, BUSINESS_TYPES } = await import('../lib/onboard')
  const { checkPassword } = await import('../lib/auth')
  const { addSupplier, recordPurchase } = await import('../lib/books')
  const { trialBalance, profitLoss, balanceSheet, gstSummary } = await import('../lib/reports')
  const { itemPerformance, reorderList } = await import('../lib/stockplan')
  const { getBrief } = await import('../lib/brief')
  const base = { kind: 'pharmacy', name: 'Shree Medicals', owner: 'Asha Kamat', phone: '98230 11111', password: 'asha-secret', state: 'Goa', branches: ['Main shop', 'Market Road'], starter: true }

  await assert.rejects(createBusiness({ ...base, kind: 'spaceship' }), /kind of business/)
  await assert.rejects(createBusiness({ ...base, password: '123' }), /6 characters/)
  await assert.rejects(createBusiness({ ...base, phone: '919322106240' }), /already has a Pedhi login/, 'the demo owner’s number is taken')

  const { orgId, userId } = await createBusiness(base)
  assert.notEqual(orgId, 1)
  const owner = (await userById(userId))!
  assert.deepEqual([owner.org_id, owner.role, owner.phone], [orgId, 'owner', '919823011111'])
  assert.ok(checkPassword('asha-secret', (await one<any>('SELECT pass_hash FROM users WHERE id=?', [userId]))!.pass_hash))
  const branches = await q<any>('SELECT id, code FROM branches WHERE org_id=? ORDER BY id', [orgId])
  assert.deepEqual(branches.map((b) => b.code), ['MAI', 'MAR'])
  const pharmacy = BUSINESS_TYPES.find((t) => t.id === 'pharmacy')!
  assert.equal((await one<any>('SELECT COUNT(*) n FROM items WHERE org_id=?', [orgId]))!.n, pharmacy.items.length)
  assert.equal((await one<any>('SELECT COUNT(*) n FROM stock s JOIN items i ON i.id=s.item_id WHERE i.org_id=?', [orgId]))!.n, pharmacy.items.length * 2)
  assert.ok(await one(`SELECT 1 FROM ledgers WHERE org_id=? AND name='Cash - Market Road'`, [orgId]), 'each branch gets its cash box')
  await assert.rejects(createBusiness({ ...base, kind: 'kirana' }), /already has a Pedhi login/, 'one mobile, one login')

  // An empty business: every screen’s data loads without errors
  const s = { orgId }
  await computeInsights(orgId)
  await getBrief(owner, s, 'en')
  await stockStatus(s); await receivables(s); await itemPerformance(s); await reorderList(s)
  const T = today()
  await profitLoss(orgId, T, T); await balanceSheet(orgId, T); await gstSummary(orgId, T.slice(0, 7))

  // First stock and first bill, then the books still balance and the demo is untouched
  const naikBills = (await salesSummary({ orgId: 1 }, T, T)).bills
  const supId = await addSupplier(owner, { name: 'Goa Pharma Distributors' })
  const para = (await one<any>('SELECT id FROM items WHERE org_id=? AND name LIKE ?', [orgId, 'Paracetamol%']))!.id
  await recordPurchase(owner, { branchId: branches[0].id, supplierId: supId as number, mode: 'credit', lines: [{ itemId: para, qty: 100, rate: 12 }] })
  const sale = await recordSale(owner, { branchId: branches[0].id, customerId: null, mode: 'cash', lines: [{ itemId: para, qty: 3 }], source: 'pos' })
  assert.equal(sale.total, 54)
  const tb = await trialBalance(orgId, T)
  assert.equal(tb.debit, tb.credit)
  assert.equal((await salesSummary(s, T, T)).bills, 1)
  assert.equal((await salesSummary({ orgId: 1 }, T, T)).bills, naikBills, 'the demo business is untouched')
  assert.ok((await stockStatus(s)).every((r) => r.item_id !== 1), 'no demo items leak in')
})

test('Twilio WhatsApp: polling answers known numbers once, the webhook rejects forged messages', async () => {
  const { createHmac } = await import('node:crypto')
  const { pollTwilio } = await import('../lib/twilio')
  const { POST } = await import('../app/api/twilio/route')
  const { waProvider } = await import('../lib/whatsapp')
  const env = { ...process.env }, realFetch = globalThis.fetch
  const sent: { to: string; body: string }[] = []
  const now = new Date().toUTCString()
  const inbox = [
    { sid: 'SM1', direction: 'inbound', from: 'whatsapp:+919322106240', body: 'help', num_media: '0', date_created: now },
    { sid: 'SM2', direction: 'inbound', from: 'whatsapp:+15550001111', body: 'hi', num_media: '0', date_created: now },
    { sid: 'SM0', direction: 'inbound', from: 'whatsapp:+919322106240', body: 'old', num_media: '0', date_created: 'Mon, 01 Jan 2024 00:00:00 +0000' },
  ]
  Object.assign(process.env, { TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'secret', WHATSAPP_TOKEN: 'meta', WHATSAPP_PHONE_NUMBER_ID: 'meta' })
  globalThis.fetch = (async (u: any, init: any) => {
    if (init?.method === 'POST') { const p = new URLSearchParams(init.body); sent.push({ to: p.get('To')!, body: p.get('Body')! }); return new Response('{}', { status: 201 }) }
    return Response.json({ messages: inbox })
  }) as any
  try {
    assert.equal(waProvider(), 'twilio', 'Twilio is used first when both are set up')
    await pollTwilio()
    assert.deepEqual(sent.map((s) => s.to), ['whatsapp:+919322106240'], 'only the owner gets an answer; unknown and old messages are ignored')
    await pollTwilio()
    assert.equal(sent.length, 1, 'a message seen twice is answered once')

    const url = 'https://pedhi.test/api/twilio'
    const form = { MessageSid: 'SM3', From: 'whatsapp:+919322106240', Body: 'help', NumMedia: '0' }
    const sig = createHmac('sha1', 'secret').update(url + Object.keys(form).sort().map((k) => k + (form as any)[k]).join('')).digest('base64')
    const req = (s: string) => new Request(url, { method: 'POST', body: new URLSearchParams(form), headers: { 'x-twilio-signature': s } })
    assert.equal((await POST(req('forged'))).status, 401)
    assert.equal(sent.length, 1, 'a forged webhook does nothing')
    assert.equal((await POST(req(sig))).status, 200)
    assert.equal(sent.length, 2, 'a signed webhook is answered')
  } finally { process.env = env; globalThis.fetch = realFetch }
})

test('live server: a shop outside Goa works on day one, and no business can touch another', async () => {
  const { createBusiness } = await import('../lib/onboard')
  const B = await import('../lib/books')
  const { adjustStock, reminderFor } = await import('../lib/ops')
  const { exportBusiness, restoreBusiness } = await import('../lib/backup')
  const { previewRows } = await import('../lib/importer')
  const { signSession, readSession, hashPassword } = await import('../lib/auth')
  const { rupees } = await import('../lib/format')
  const { orgId, userId } = await createBusiness({ kind: 'hardware', name: 'Pune Steel', owner: 'Asha Patil', phone: '98230 99999', password: 'secret1', state: 'Maharashtra', branches: ['Main'], starter: true })
  const asha = (await userById(userId))!
  const branchId = (await one<any>('SELECT id FROM branches WHERE org_id=?', [orgId]))!.id
  const [cement] = await q<any>('SELECT * FROM items WHERE org_id=? ORDER BY id', [orgId])
  await adjustStock(asha, cement.id, branchId, 100, 'adjust', 'count')
  const bill = (mode: 'cash' | 'upi' | 'credit', customerId?: number) => recordSale(asha, { branchId, mode, customerId, lines: [{ itemId: cement.id, qty: 1 }] })

  // tax: a local buyer without a GSTIN is charged CGST + SGST, not IGST
  const buyer = await B.addCustomer(asha, { name: 'Local Buyer', phone: '9823011111', branchId, creditLimit: 100000 })
  const s = await bill('credit', buyer.id)
  const led = (await q<any>('SELECT l.name FROM voucher_lines vl JOIN vouchers v ON v.id=vl.voucher_id JOIN ledgers l ON l.id=vl.ledger_id WHERE v.sale_id=?', [s.id])).map((r) => r.name)
  assert.ok(led.includes('Output CGST') && !led.includes('Output IGST'), led.join())

  // no bank and no UPI ID yet: a clear message, and no broken payment link
  await assert.rejects(bill('upi'), /Add your bank account first/)
  assert.ok(!(await reminderFor(asha, buyer.id)).text.includes('upi://'))
  await B.addBank(asha, 'HDFC Bank', 0)
  assert.equal((await bill('upi')).total, 410)
  await assert.rejects(B.setBusinessDetails(asha, { gstin: '30ABCDE1234F1Z5', upi: '' }), /is from Goa/)
  await B.setBusinessDetails(asha, { gstin: '27ABCDE1234F1Z5', upi: 'pune@okaxis' })
  assert.match((await reminderFor(asha, buyer.id)).text, /pa=pune@okaxis/)

  // bill numbers never repeat, even after an undo
  const first = await bill('cash'); await bill('cash'); await undoSale(asha, first.id); await undoSale(asha, (await bill('cash')).id); await bill('cash')
  const nos = (await q<any>('SELECT invoice_no FROM sales WHERE org_id=?', [orgId])).map((r) => r.invoice_no)
  assert.equal(new Set(nos).size, nos.length, nos.join())
  assert.ok(nos.includes('MAI-000006'), 'a cancelled number is not given out again: ' + nos.join())

  // prices can be changed; the GST rate is fixed once the item has bills
  await B.editItem(asha, cement.id, { price: 425, cost: 380, gstRate: 18 })
  assert.equal((await bill('cash')).total, 425)
  await assert.rejects(B.editItem(asha, cement.id, { price: 425, cost: 380, gstRate: 5 }), /already has bills/)
  assert.deepEqual([rupees('₹1,250.50'), rupees('10.20'), rupees('')], [1251, 10, 0], 'paise are not read as rupees')
  const rows = await previewRows(orgId, [['n', 'p', 'g'], ['Chain', '1000', '3'], ['Cola', '40', '40']], { name: 0, price: 1, gst_rate: 2 })
  assert.deepEqual(rows.map((r) => !!r.problem), [true, false])

  // walls between businesses
  const suresh = (await userById(1))!
  const sup = await B.addSupplier(asha, { name: 'Pune Traders' })
  await assert.rejects(B.recordPurchase(asha, { branchId: 3, supplierId: sup, mode: 'credit', lines: [{ itemId: cement.id, qty: 5, rate: 10 }] }), /Unknown branch/)
  await assert.rejects(B.closeDay(asha, 3, 0), /Unknown branch/)
  await assert.rejects(B.editItem(suresh, cement.id, { price: 1, cost: 1, gstRate: 18 }), /Unknown item/)
  const mine = await exportBusiness(orgId)
  assert.deepEqual([mine.orgs.length, mine.users.length, (mine.sales as any[]).every((r) => r.org_id === orgId)], [1, 1, true])
  assert.ok(mine.voucher_lines.length && mine.stock.length && !JSON.stringify(mine).includes('Naik'))
  await assert.rejects(restoreBusiness(orgId, JSON.stringify({ app: 'pedhi', tables: mine })), /Other businesses use this/)
  assert.ok(await one('SELECT 1 FROM orgs WHERE id=1'), 'the refused restore changed nothing')

  // a changed password, or a removed person, is signed out everywhere
  const cookie = await signSession(userId)
  assert.equal(await readSession(cookie), userId)
  await run('UPDATE users SET pass_hash=? WHERE id=?', [hashPassword('secret2'), userId])
  assert.equal(await readSession(cookie), null)
  await run('UPDATE users SET pass_hash=NULL WHERE id=?', [userId])
  assert.equal(await readSession(await signSession(userId)), null)
})

test('backup: a business restores its own file on its own server, books and all', async () => {
  const { exportBusiness, restoreBusiness } = await import('../lib/backup')
  const { trialBalance } = await import('../lib/reports')
  const file = JSON.stringify({ app: 'pedhi', tables: await exportBusiness(1) })
  const before = await one<any>('SELECT (SELECT COUNT(*) FROM sales WHERE org_id=1) s, (SELECT SUM(qty) FROM stock) q')
  await seed() // a clean server with only this business
  await restoreBusiness(1, file)
  const after = await one<any>('SELECT (SELECT COUNT(*) FROM sales) s, (SELECT COUNT(*) FROM orgs) o')
  assert.deepEqual([after.s, after.o], [before.s, 1])
  assert.ok((await trialBalance(1, today())) !== undefined)
  assert.equal((await one<any>('SELECT COALESCE(SUM(amount),0) d FROM voucher_lines'))!.d, 0, 'the restored books balance')
})

test('loose goods: 1.5 kg and ₹42.50 bill, return and report to the exact rupee; bags stay whole', async () => {
  const { createBusiness } = await import('../lib/onboard')
  const B = await import('../lib/books')
  const { adjustStock } = await import('../lib/ops')
  const { gstSummary, trialBalance } = await import('../lib/reports')
  const { topItems } = await import('../lib/metrics')
  const { orgId, userId } = await createBusiness({ kind: 'kirana', name: 'Loose Kirana', owner: 'Nita Shah', phone: '9823077777', password: 'secret1', state: 'Gujarat', branches: ['Main'], starter: true })
  const nita = (await userById(userId))!
  const branchId = (await one<any>('SELECT id FROM branches WHERE org_id=?', [orgId]))!.id
  const id = async (n: string) => (await one<any>('SELECT id FROM items WHERE org_id=? AND name LIKE ?', [orgId, n + '%']))!.id
  const sugar = await id('Sugar'), atta = await id('Atta')
  const qty = async (i: number) => (await one<any>('SELECT qty FROM stock WHERE item_id=? AND branch_id=?', [i, branchId]))!.qty
  await B.editItem(nita, sugar, { price: 42.5, cost: 38.25, gstRate: 5 })
  await adjustStock(nita, sugar, branchId, 10, 'adjust', 'count'); await adjustStock(nita, atta, branchId, 5, 'adjust', 'count')

  // 1.5 × 42.50 = 63.75 → ₹64; ten sales of 0.1 kg leave no crumbs of rounding in the stock
  const s = await recordSale(nita, { branchId, mode: 'cash', lines: [{ itemId: sugar, qty: 1.5 }] })
  assert.equal(s.total, 64)
  for (let i = 0; i < 10; i++) await recordSale(nita, { branchId, mode: 'cash', lines: [{ itemId: sugar, qty: 0.1 }] })
  assert.equal(await qty(sugar), 7.5)
  await assert.rejects(recordSale(nita, { branchId, mode: 'cash', lines: [{ itemId: atta, qty: 1.5 }] }), /sold by the bag/)
  await assert.rejects(recordSale(nita, { branchId, mode: 'cash', lines: [{ itemId: sugar, qty: 1.23456 }] }), /3 decimals/)

  await B.returnSale(nita, s.id, [{ itemId: sugar, qty: 0.5 }], 'cash')
  assert.equal(await qty(sugar), 8)
  await assert.rejects(B.returnSale(nita, s.id, [{ itemId: sugar, qty: 1.25 }], 'cash'), /Only 1 kg/)
  const sup = await B.addSupplier(nita, { name: 'Sugar Mill' })
  await B.recordPurchase(nita, { branchId, supplierId: sup, mode: 'credit', lines: [{ itemId: sugar, qty: 25.25, rate: 38.4 }] })
  assert.equal(await qty(sugar), 33.25)

  const g = await gstSummary(orgId, today().slice(0, 7))
  const sales = -(await one<any>(`SELECT SUM(vl.amount) a FROM voucher_lines vl JOIN vouchers v ON v.id=vl.voucher_id JOIN ledgers l ON l.id=vl.ledger_id WHERE v.org_id=? AND l.grp='Sales Accounts'`, [orgId]))!.a
  assert.equal(g.totals.taxable, sales, 'the GST summary matches the books')
  const inv = (await one<any>('SELECT total, tax FROM sales WHERE id=?', [s.id]))!
  const booked = -(await one<any>(`SELECT SUM(vl.amount) a FROM voucher_lines vl JOIN vouchers v ON v.id=vl.voucher_id JOIN ledgers l ON l.id=vl.ledger_id WHERE v.sale_id=? AND l.grp='Duties & Taxes'`, [s.id]))!.a
  assert.equal(inv.tax, booked, 'tax on the printed bill is the tax in the books')
  assert.equal((await one<any>('SELECT ABS(SUM(vl.amount)) d FROM voucher_lines vl JOIN vouchers v ON v.id=vl.voucher_id WHERE v.org_id=?', [orgId]))!.d, 0)
  assert.equal((await topItems({ orgId }, today(), today()))[0].qty, 2.5)
  assert.ok(await trialBalance(orgId, today()))
  assert.equal((await one<any>('SELECT ROUND(SUM(qty),3) q FROM stock_moves WHERE item_id=?', [sugar]))!.q, 33.25, 'stock equals its movements')

  const cat = await loadCatalogue(orgId)
  const read = (t: string) => { const p = parseMessage(t, cat); return p.lines.map((l) => [l.itemId, l.qty]) }
  assert.deepEqual(read('dedh kilo sugar cash'), [[sugar, 1.5]])
  assert.deepEqual(read('500 gram cheeni aur 2 bag atta'), [[sugar, 0.5], [atta, 2]])
  assert.deepEqual(read('sugar 2.25 kg'), [[sugar, 2.25]])
  assert.deepEqual(parseMessage('1 cotton shirt cash', { items: [{ id: 9, name: 'Cotton Shirt (men)', aliases: 'shirt', unit: 'pc', price: 799 }], customers: [] }).lines.map((l) => [l.itemId, l.qty]), [[9, 1]])
  const bill = await handleInbound(nita, 'dhai kilo sugar cash')
  assert.match(bill.reply, /2\.5 kg Sugar/); assert.match(bill.reply, /Total ₹106/)
})

test('demo: the story is the same on any date', async () => {
  const mapusa = (await computeInsights(1)).find((i) => i.key === 'sales:2')
  assert.match(mapusa!.title_en, /down 29%/)
})

test('pilot: cancelled bills stay on record, customers and branches can be changed, and only the invited sign up', async () => {
  const { createBusiness } = await import('../lib/onboard')
  const B = await import('../lib/books')
  const { adjustStock } = await import('../lib/ops')
  const P = await import('../lib/pilot')
  const base = { kind: 'hardware', name: 'Invite Hardware', owner: 'Manoj Rane', phone: '9823066666', password: 'secret1', state: 'Goa', branches: ['Main'], starter: true }
  process.env.PEDHI_INVITE = 'Pedhi-Five'
  await assert.rejects(createBusiness(base), /invite code/)
  await assert.rejects(createBusiness({ ...base, invite: 'guess' }), /invite code/)
  const { orgId, userId } = await createBusiness({ ...base, invite: ' pedhi-five ' })
  delete process.env.PEDHI_INVITE
  const manoj = (await userById(userId))!
  const main = (await one<any>('SELECT id FROM branches WHERE org_id=?', [orgId]))!.id
  const [cement] = await q<any>('SELECT id FROM items WHERE org_id=? ORDER BY id', [orgId])
  await adjustStock(manoj, cement.id, main, 20, 'adjust', 'count')
  const c = await B.addCustomer(manoj, { name: 'Shetye Bros', branchId: main, creditLimit: 50000 })
  const bill = await recordSale(manoj, { branchId: main, customerId: c.id, mode: 'credit', lines: [{ itemId: cement.id, qty: 2 }] })

  // a name fix reaches the books, the old short name still works on WhatsApp, and tax already charged can't be rewritten
  await B.editCustomer(manoj, c.id, { name: 'Shetye and Sons', phone: '9822044444', gstin: '30ABCDE1234F1Z5' })
  assert.equal((await one<any>('SELECT name FROM ledgers WHERE customer_id=?', [c.id]))!.name, 'Shetye and Sons')
  assert.equal(parseMessage('shetye ko 1 bori cement', await loadCatalogue(orgId)).customerId, c.id)
  await assert.rejects(B.editCustomer(manoj, c.id, { name: 'Shetye and Sons', phone: '', gstin: '27ABCDE1234F1Z5' }), /already has bills taxed for Goa/)
  await assert.rejects(B.editCustomer((await userById(1))!, c.id, { name: 'X Y', phone: '', gstin: '' }), /Unknown customer/)

  await undoSale(manoj, bill.id)
  const gone = (await q<any>('SELECT * FROM cancelled_bills WHERE org_id=?', [orgId]))
  assert.deepEqual([gone.length, gone[0].invoice_no, gone[0].total, gone[0].customer, gone[0].user_id], [1, 'MAI-000001', 820, 'Shetye and Sons', userId])
  assert.match(gone[0].items, /2 bag UltraTech Cement 50kg @ ₹410/)

  await B.addBranch(manoj, 'Mainland')
  await assert.rejects(B.addBranch(manoj, 'mainland'), /already have a branch/)
  const two = (await one<any>(`SELECT id, code FROM branches WHERE org_id=? AND name='Mainland'`, [orgId]))!
  assert.equal(two.code, 'MAI2', 'bill numbers of two branches can’t be mixed up')
  await adjustStock(manoj, cement.id, two.id, 5, 'adjust', 'count')
  await recordSale(manoj, { branchId: two.id, mode: 'cash', lines: [{ itemId: cement.id, qty: 1 }] })
  assert.equal((await one<any>('SELECT invoice_no n FROM sales WHERE branch_id=?', [two.id]))!.n, 'MAI2-000001')

  process.env.PEDHI_ADMIN = '98230 66666, 9000000000'
  assert.ok(P.isAdmin(manoj)); assert.ok(!P.isAdmin((await userById(1))!))
  process.env.PEDHI_ADMIN = ''
  assert.ok(!P.isAdmin(manoj), 'nobody is an admin unless named')
  await P.sendFeedback(manoj, { text: 'Bill print chhota chahiye', rating: 4, path: '/sales' })
  await assert.rejects(P.sendFeedback(manoj, { text: ' ', rating: 9, path: '/' }), /few words/)
  assert.equal((await P.allFeedback())[0].shop, 'Invite Hardware')
  const shop = (await P.pilotShops()).find((s) => s.id === orgId)!
  assert.deepEqual([shop.bills, shop.branches, shop.days.length, shop.days[6].bills], [1, 2, 7, 1])
  assert.ok(!(await P.pilotShops()).some((s) => s.id === 1), 'the demo is not a pilot shop')
})
