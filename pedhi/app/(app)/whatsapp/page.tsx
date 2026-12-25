import { redirect } from 'next/navigation'
import { thread } from '@/lib/ingest'
import { allUsers, getUser, isFamily } from '@/lib/session'
import { isDemo } from '@/lib/seed'
import { waEnabled } from '@/lib/whatsapp'
import { Simulator } from './Simulator'

const SAMPLES: Record<string, string[]> = {
  owner: ['brief', 'Kya expire hone wala hai?', 'What should I order?', 'Kiska udhaar sabse zyada baki hai?', 'Aaj kitni sale hui?'],
  family: ['brief', 'Who owes us money?', 'Which branch has the lowest margin this week?'],
  manager: ['20 bag Dalmia cement aaya exp 02/2027', 'YES 395 355', 'yes', '5 ultratech cement and 20 sariya 12mm to Bardez on udhaar', 'Lobo paid 20000 by UPI'],
  staff: ['Dhavalikar ko 10 bori ACC cement udhaar', 'haan', '4 led bulb aur 2 kg nails cash', 'Sawant ne 5000 cash diye', 'undo'],
}

// For a business other than the demo: samples that don't name the demo's customers or items
const GENERIC: Record<string, string[]> = {
  owner: ['brief', 'Aaj kitni sale hui?', 'What should I order?', 'Kya expire hone wala hai?'],
  family: ['brief', 'Who owes us money?', 'Which items have rising demand?'],
  manager: ['hi', 'What should I order?', 'Aaj kitni sale hui?'],
  staff: ['hi', 'Aaj kitni sale hui?'],
  ca: ['hi'],
}

export default async function WhatsApp({ searchParams }: PageProps<'/whatsapp'>) {
  const me = await getUser()
  if (me.role === 'ca') redirect('/books')
  const sp = await searchParams
  const people = isFamily(me) ? (await allUsers()).filter((u) => u.org_id === me.org_id && u.role !== 'ca') : [me]
  const as = people.find((p) => p.id === Number(sp.as)) ?? (isFamily(me) ? people.find((p) => p.role === 'staff' && p.branch_id === 3) ?? me : me)
  const msgs = await thread(me.org_id, as.id)
  return (
    <Simulator me={{ id: me.id, family: isFamily(me) }} people={people.map((p) => ({ id: p.id, name: p.name, title: p.title, role: p.role, phone: p.phone }))}
      as={{ id: as.id, name: as.name, title: as.title, role: as.role, lang: as.lang }} msgs={msgs} samples={isDemo(me.org_id) ? SAMPLES[as.role] : GENERIC[as.role]} live={waEnabled()} org={me.org} />
  )
}
