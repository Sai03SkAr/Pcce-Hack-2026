import { exportBusiness } from '@/lib/backup'
import { today } from '@/lib/format'
import { getUser } from '@/lib/session'

// Everything about this business in one file: the owner keeps it safe, and can restore it on any machine.
export async function GET() {
  const u = await getUser()
  if (u.role !== 'owner' && u.role !== 'family') return new Response('Only the family can download a backup.', { status: 403 })
  const body = JSON.stringify({ app: 'pedhi', version: 1, exported_at: new Date().toISOString(), org: u.org, tables: await exportBusiness(u.org_id) })
  return new Response(body, { headers: { 'Content-Type': 'application/json', 'Content-Disposition': `attachment; filename="pedhi-backup-${today()}.json"` } })
}
