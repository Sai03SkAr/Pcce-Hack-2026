import type { Metadata } from 'next'
import { connection } from 'next/server'
import { LegalPage } from '@/components/LegalPage'
import { support } from '@/lib/pilot'

export const metadata: Metadata = { title: 'Privacy · Pedhi' }

export default async function Privacy() {
  await connection() // the support contact comes from the server's settings
  return <LegalPage title="Privacy" support={support()} intro="What Pedhi keeps about your business and your customers, in plain words." sections={[
    ['What we keep', ['Your business name, state, GSTIN and UPI ID; the names, mobile numbers and roles of the people you add; and everything you enter: items, stock, bills, payments, customers, suppliers and notes.', 'Passwords are stored scrambled. We can’t read them.', 'We also keep a log of who did what and when, so you can check it under Activity.']],
    ['Why we keep it', ['To run your billing, stock, udhaar and books, and to send you the reports and reminders you ask for. We don’t sell it, and we don’t show it to advertisers or other shops.']],
    ['Your customers’ details', ['You decide which customers to add, so please tell them you keep their name, number and account in Pedhi, and only send reminders to people who have agreed to get messages from your shop.']],
    ['Who else handles it', ['The company that hosts our server and the one that stores our backups.', 'Groq, an AI company outside India, reads the questions and messages you type or speak to Pedhi, with the item and customer names needed to understand them. We send them only so Pedhi can understand and answer you.', 'WhatsApp (Meta), when you send or receive messages through it.']],
    ['What the Pedhi team can see', ['While Pedhi is on trial, we see how many bills each shop makes a day and the feedback you send. We open a shop’s own records only to fix a problem you report, or if the law requires it.']],
    ['Your choices', ['Download everything at any time: Books → CA pack → Download backup.', 'Ask us to correct or delete your business and its data. We delete it within 30 days; copies in backups are gone within 90 days after that, unless the law makes us keep something.']],
    ['If something goes wrong', ['If your data is ever leaked, we will tell you and the authorities promptly, and say what happened and what to do.']],
  ]} />
}
