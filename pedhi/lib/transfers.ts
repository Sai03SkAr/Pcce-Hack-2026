// Moving stock between branches as a hand-off between people, not a silent edit:
// the owner asks → the sending branch is told and marks it Sent (stock leaves) →
// the receiving branch marks it Received (stock arrives) → the owner is told it's done.
// Every step notifies the right people in the app and on WhatsApp.
import { one, q, run, tx } from './db'
import { nowTs, qtyProblem, today } from './format'
import { OpError, audit } from './errors'
import type { User } from './session'
import { sendText } from './whatsapp'

export type Transfer = {
  id: number; item: string; unit: string; qty: number; from_id: number; to_id: number; from_name: string; to_name: string
  status: 'requested' | 'sent' | 'received'; asked_by: string; ts: string
}

const SELECT = `SELECT t.id, i.name item, i.unit, t.qty, t.from_branch from_id, t.to_branch to_id, f.name from_name, b.name to_name,
  t.status, u.name asked_by, t.ts_requested ts
  FROM transfers t JOIN items i ON i.id=t.item_id JOIN branches f ON f.id=t.from_branch JOIN branches b ON b.id=t.to_branch
  JOIN users u ON u.id=t.requested_by`

/** People who look after a branch: its own staff and manager; the owner if nobody works there. */
async function peopleAt(orgId: number, branchId: number) {
  const at = await q<{ id: number }>(`SELECT id FROM users WHERE org_id=? AND branch_id=? AND role IN ('staff','manager') AND pass_hash IS NOT NULL`, [orgId, branchId])
  return at.length ? at.map((r) => r.id) : (await q<{ id: number }>(`SELECT id FROM users WHERE org_id=? AND role='owner'`, [orgId])).map((r) => r.id)
}

/** A notification in the app, the same text in the person's WhatsApp chat, and a real WhatsApp message when it is set up. */
export async function notify(orgId: number, userIds: number[], text: string, href = '/inbox') {
  const people = await q<{ id: number; phone: string | null }>(
    `SELECT id, phone FROM users WHERE org_id=? AND id IN (${[...new Set(userIds)].map(Number).join(',') || 0})`, [orgId])
  for (const p of people) {
    await run('INSERT INTO notifications (org_id, user_id, ts, text, href) VALUES (?,?,?,?,?)', [orgId, p.id, nowTs(), text, href])
    await run('INSERT INTO messages (org_id, user_id, dir, body, ts, meta) VALUES (?,?,?,?,?,?)', [orgId, p.id, 'out', text, nowTs(), '{"kind":"notice"}'])
    if (p.phone) sendText(p.phone, text).catch((e) => console.error('notify: WhatsApp failed', e))
  }
}

/** Can this person act for that branch? Their own branch, or any branch if they are not tied to one. */
const actsFor = (u: User, branchId: number) => u.role !== 'ca' && (!u.branch_id || u.branch_id === branchId)

export async function requestTransfer(u: User, itemId: number, from: number, to: number, qty: number) {
  if (u.role === 'staff' || u.role === 'ca') throw new OpError('Transfers need a manager or the owner.')
  if (u.branch_id && u.branch_id !== from && u.branch_id !== to) throw new OpError(`You can only move stock in or out of ${u.branch}.`)
  if (!(qty > 0) || from === to) throw new OpError('Pick two branches and a quantity above zero.')
  const it = await one<any>('SELECT name, unit FROM items WHERE id=? AND org_id=?', [itemId, u.org_id])
  const bs = await q<any>('SELECT id, name FROM branches WHERE org_id=? AND id IN (?,?)', [u.org_id, from, to])
  if (!it || bs.length !== 2) throw new OpError('Unknown item or branch.')
  const bad = qtyProblem(it, qty)
  if (bad) throw new OpError(bad)
  const name = (id: number) => bs.find((b: any) => b.id === id).name
  const have = (await one<any>('SELECT qty FROM stock WHERE item_id=? AND branch_id=?', [itemId, from]))?.qty ?? 0
  if (have < qty) throw new OpError(`${name(from)} only has ${have} ${it.unit}.`)
  if (await one(`SELECT 1 FROM transfers WHERE org_id=? AND item_id=? AND to_branch=? AND status!='received'`, [u.org_id, itemId, to]))
    throw new OpError(`${it.name} for ${name(to)} is already asked for. It shows under Transfers until it arrives.`)
  const id = await run(`INSERT INTO transfers (org_id, item_id, from_branch, to_branch, qty, status, requested_by, ts_requested) VALUES (?,?,?,?,?,'requested',?,?)`,
    [u.org_id, itemId, from, to, qty, u.id, nowTs()])
  await audit(u, u.org_id, 'transfer_request', `${qty} ${it.unit} ${it.name}: ${name(from)} → ${name(to)}`)
  await notify(u.org_id, await peopleAt(u.org_id, from),
    `📦 Please send ${qty} ${it.unit} ${it.name} from ${name(from)} to ${name(to)}. Asked by ${u.name}.\nPress *Sent* in Pedhi once it leaves.`)
  return { id, item: it.name, unit: it.unit, qty, from: name(from), to: name(to) }
}

/** The sending branch hands it over: stock leaves now and is on the road until the other branch receives it. */
export async function sendTransfer(u: User, id: number) {
  const t = await one<Transfer>(`${SELECT} WHERE t.id=? AND t.org_id=?`, [id, u.org_id])
  if (!t) throw new OpError('Unknown transfer.')
  if (t.status !== 'requested') throw new OpError('This transfer was already sent.')
  if (!actsFor(u, t.from_id)) throw new OpError(`Only ${t.from_name} can mark this as sent.`)
  const itemId = (await one<any>('SELECT item_id FROM transfers WHERE id=?', [id]))!.item_id
  await tx(async (x) => {
    const have = (await one<any>('SELECT qty FROM stock WHERE item_id=? AND branch_id=?', [itemId, t.from_id], x))?.qty ?? 0
    if (have < t.qty) throw new OpError(`${t.from_name} only has ${have} ${t.unit} now.`)
    await run('UPDATE stock SET qty = ROUND(qty - ?, 3) WHERE item_id=? AND branch_id=?', [t.qty, itemId, t.from_id], x)
    await run('INSERT INTO stock_moves (org_id, item_id, branch_id, day, type, qty, ref, user_id) VALUES (?,?,?,?,?,?,?,?)',
      [u.org_id, itemId, t.from_id, today(), 'transfer', -t.qty, `Transfer #${id} to ${t.to_name}`, u.id], x)
    await run(`UPDATE transfers SET status='sent', sent_by=?, ts_sent=? WHERE id=?`, [u.id, nowTs(), id], x)
  })
  await audit(u, u.org_id, 'transfer_sent', `#${id} ${t.qty} ${t.unit} ${t.item}: ${t.from_name} → ${t.to_name}`)
  const asker = (await one<any>('SELECT requested_by FROM transfers WHERE id=?', [id]))!.requested_by
  await notify(u.org_id, await peopleAt(u.org_id, t.to_id),
    `🚚 ${t.qty} ${t.unit} ${t.item} is on its way from ${t.from_name} (sent by ${u.name}).\nPress *Received* in Pedhi when it arrives.`)
  await notify(u.org_id, [asker], `🚚 ${t.from_name} has sent ${t.qty} ${t.unit} ${t.item} to ${t.to_name}. Waiting for ${t.to_name} to receive it.`)
}

/** The receiving branch confirms: stock arrives, and the owner and family hear it is done. */
export async function receiveTransfer(u: User, id: number) {
  const t = await one<Transfer>(`${SELECT} WHERE t.id=? AND t.org_id=?`, [id, u.org_id])
  if (!t) throw new OpError('Unknown transfer.')
  if (t.status !== 'sent') throw new OpError(t.status === 'received' ? 'This transfer was already received.' : `${t.from_name} hasn't sent it yet.`)
  if (!actsFor(u, t.to_id)) throw new OpError(`Only ${t.to_name} can mark this as received.`)
  const row = (await one<any>('SELECT item_id, requested_by FROM transfers WHERE id=?', [id]))!
  await tx(async (x) => {
    await run('INSERT INTO stock (item_id, branch_id, qty) VALUES (?,?,?) ON CONFLICT (item_id, branch_id) DO UPDATE SET qty = ROUND(qty + excluded.qty, 3)', [row.item_id, t.to_id, t.qty], x)
    await run('INSERT INTO stock_moves (org_id, item_id, branch_id, day, type, qty, ref, user_id) VALUES (?,?,?,?,?,?,?,?)',
      [u.org_id, row.item_id, t.to_id, today(), 'transfer', t.qty, `Transfer #${id} from ${t.from_name}`, u.id], x)
    await run(`UPDATE transfers SET status='received', received_by=?, ts_received=? WHERE id=?`, [u.id, nowTs(), id], x)
  })
  await audit(u, u.org_id, 'transfer_received', `#${id} ${t.qty} ${t.unit} ${t.item}: ${t.from_name} → ${t.to_name}`)
  const family = (await q<{ id: number }>(`SELECT id FROM users WHERE org_id=? AND role IN ('owner','family') AND pass_hash IS NOT NULL`, [u.org_id])).map((r) => r.id)
  await notify(u.org_id, [row.requested_by, ...family],
    `✅ Done: ${t.to_name} received ${t.qty} ${t.unit} ${t.item} from ${t.from_name} (checked by ${u.name}). ${t.to_name} can sell it now.`)
}

/** Transfers waiting on someone at this person's branch: to send from it, or to receive at it. People not tied to a branch track them in Notifications instead. */
export async function myTransferTasks(u: User) {
  if (!u.branch_id || u.role === 'ca') return []
  return q<Transfer>(`${SELECT} WHERE t.org_id=? AND ((t.status='requested' AND t.from_branch=?) OR (t.status='sent' AND t.to_branch=?)) ORDER BY t.id`, [u.org_id, u.branch_id, u.branch_id])
}

export async function openTransfers(orgId: number) {
  return q<Transfer>(`${SELECT} WHERE t.org_id=? AND (t.status!='received' OR t.ts_received >= ?) ORDER BY t.id DESC`, [orgId, today()])
}

export const unreadCount = async (u: User) =>
  (await one<{ n: number }>('SELECT COUNT(*) n FROM notifications WHERE user_id=? AND read=0', [u.id]))!.n

export const myNotifications = (u: User) =>
  q<{ id: number; ts: string; text: string; href: string; read: number }>('SELECT * FROM notifications WHERE user_id=? ORDER BY id DESC LIMIT 50', [u.id])
