// One business's data in one file. The server holds many businesses, so every table is filtered to the caller's own.
import { db, one, q, tx } from './db'
import { OpError } from './errors'
import { SCHEMA, TABLES } from './schema'

// Tables without an org_id belong to a business through their parent row.
const VIA: Record<string, string> = {
  orgs: 'id = ?',
  stock: 'item_id IN (SELECT id FROM items WHERE org_id=?)',
  sale_items: 'sale_id IN (SELECT id FROM sales WHERE org_id=?)',
  cash_closings: 'branch_id IN (SELECT id FROM branches WHERE org_id=?)',
  voucher_lines: 'voucher_id IN (SELECT id FROM vouchers WHERE org_id=?)',
  purchase_items: 'purchase_id IN (SELECT id FROM purchases WHERE org_id=?)',
  return_items: 'return_id IN (SELECT id FROM returns WHERE org_id=?)',
}

export async function exportBusiness(orgId: number) {
  const tables: Record<string, unknown[]> = {}
  for (const t of TABLES) tables[t] = await q(`SELECT * FROM ${t} WHERE ${VIA[t] ?? 'org_id = ?'}`, [orgId])
  return tables
}

/** Replaces this business's data with a backup. Rows keep their ids, so it only runs where no other business could be touched. */
export async function restoreBusiness(orgId: number, text: string) {
  const bad = new OpError('That file is not a Pedhi backup.')
  let data: any
  try { data = JSON.parse(text) } catch { throw bad }
  if (data?.app !== 'pedhi' || !data.tables || typeof data.tables !== 'object') throw bad
  const names = Object.keys(data.tables)
  if (names.some((n) => !TABLES.includes(n) || !Array.isArray(data.tables[n]))) throw new OpError('The backup has tables this version does not know.')
  if (data.tables.orgs?.length !== 1 || !data.tables.users?.some((x: any) => x.role === 'owner')) throw new OpError('The backup must hold one business and its owner.')
  if (await one('SELECT 1 FROM orgs WHERE id<>?', [orgId])) throw new OpError('Other businesses use this Pedhi server, so a backup can’t be restored from here. Ask Pedhi support to restore it for you.')
  await db.executeMultiple(TABLES.map((t) => `DROP TABLE IF EXISTS ${t};`).join('\n') + SCHEMA)
  await tx(async (t) => {
    for (const n of names) for (const row of data.tables[n] as Record<string, unknown>[]) {
      const cols = Object.keys(row).filter((c) => /^[a-z_]+$/.test(c))
      if (cols.length) await t.execute({ sql: `INSERT INTO ${n} (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`, args: cols.map((c) => row[c] as any) })
    }
  })
}
