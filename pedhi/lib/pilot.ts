// Running the pilot: feedback from the shops, and how much each shop really uses Pedhi. Counts only, never their amounts.
import { q, run } from './db'
import { addDays, nowTs, today } from './format'
import { OpError } from './errors'
import { isDemo } from './seed'
import type { User } from './session'

/** Whom a shop can call for help: PEDHI_SUPPORT, e.g. "98220 12345". */
export const support = () => process.env.PEDHI_SUPPORT?.trim() || ''

/** The people who run Pedhi, by mobile number: PEDHI_ADMIN=9822012345,9822054321 */
export const isAdmin = (u: User) => {
  const last10 = (s: string) => s.replace(/\D/g, '').slice(-10)
  return !!u.phone && (process.env.PEDHI_ADMIN ?? '').split(',').map(last10).some((p) => p.length === 10 && p === last10(u.phone))
}

export async function sendFeedback(u: User, f: { text: string; rating: number | null; path: string }) {
  const text = f.text.trim().slice(0, 2000)
  if (text.length < 3) throw new OpError('Write a few words so we know what to fix.')
  const rating = Number.isInteger(f.rating) && f.rating! >= 1 && f.rating! <= 5 ? f.rating : null
  await run('INSERT INTO feedback (org_id, user_id, ts, path, rating, text) VALUES (?,?,?,?,?,?)', [u.org_id, u.id, nowTs(), f.path.slice(0, 100), rating, text])
}

export type Shop = { id: number; name: string; kind: string | null; state: string; owner: string; phone: string | null; since: string | null; branches: number; people: number; active: number; items: number; bills: number; last: string | null; days: { day: string; bills: number }[] }
export async function pilotShops(): Promise<Shop[]> {
  const week = Array.from({ length: 7 }, (_, i) => addDays(today(), i - 6))
  const shops = (await q<any>(`SELECT o.id, o.name, o.kind, o.state, u.name owner, u.phone,
      (SELECT MIN(ts) FROM audit a WHERE a.org_id=o.id) since, (SELECT COUNT(*) FROM branches b WHERE b.org_id=o.id) branches,
      (SELECT COUNT(*) FROM users p WHERE p.org_id=o.id AND p.pass_hash IS NOT NULL) people, (SELECT COUNT(*) FROM items i WHERE i.org_id=o.id) items,
      (SELECT COUNT(DISTINCT user_id) FROM audit a WHERE a.org_id=o.id AND a.ts >= ?) active,
      (SELECT COUNT(*) FROM sales s WHERE s.org_id=o.id) bills, (SELECT MAX(ts) FROM sales s WHERE s.org_id=o.id) last
    FROM orgs o LEFT JOIN users u ON u.id=(SELECT MIN(id) FROM users WHERE org_id=o.id AND role='owner') ORDER BY o.id`, [week[0]])).filter((o) => !isDemo(o.id))
  const per = await q<any>('SELECT org_id, day, COUNT(*) n FROM sales WHERE day >= ? GROUP BY org_id, day', [week[0]])
  return shops.map((o) => ({ ...o, days: week.map((day) => ({ day, bills: per.find((p) => p.org_id === o.id && p.day === day)?.n ?? 0 })) }))
}

export const allFeedback = () => q<{ id: number; ts: string; path: string; rating: number | null; text: string; shop: string; person: string; role: string; phone: string | null }>(
  `SELECT f.id, f.ts, f.path, f.rating, f.text, o.name shop, u.name person, u.role, u.phone FROM feedback f JOIN orgs o ON o.id=f.org_id JOIN users u ON u.id=f.user_id ORDER BY f.id DESC LIMIT 300`)
