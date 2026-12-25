// Support tool for an owner who is locked out: npm run reset-password -- 9822012345
// Check who is asking first (call them on that number). Prints a temporary password; they change it under People.
import { randomInt } from 'node:crypto'
import { one, run } from '../lib/db'
import { audit } from '../lib/errors'
import { hashPassword } from '../lib/auth'

const digits = (process.argv[2] ?? '').replace(/\D/g, '')
const phone = digits.length === 10 ? '91' + digits : digits
const u = await one<{ id: number; org_id: number; name: string; org: string }>('SELECT u.id, u.org_id, u.name, o.name org FROM users u JOIN orgs o ON o.id=u.org_id WHERE u.phone=? AND u.pass_hash IS NOT NULL', [phone])
if (!u) { console.error('No Pedhi login with that mobile number.'); process.exit(1) }
const password = String(randomInt(10_000_000, 100_000_000))
await run('UPDATE users SET pass_hash=? WHERE id=?', [hashPassword(password), u.id])
await audit(u, u.org_id, 'password', `Pedhi support reset the password for ${u.name}`)
console.log(`${u.name}, ${u.org}: temporary password ${password}`)
