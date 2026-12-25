import type { Metadata } from 'next'
import { connection } from 'next/server'
import { LegalPage } from '@/components/LegalPage'
import { support } from '@/lib/pilot'

export const metadata: Metadata = { title: 'Terms · Pedhi' }

export default async function Terms() {
  await connection()
  return <LegalPage title="Terms" support={support()} intro="Pedhi is on trial with a small number of shops. These are the rules, in plain words." sections={[
    ['It is a trial', ['Pedhi is free during the trial. It is new, so it can have mistakes or be unavailable at times. Keep your own records, on paper or in your old software, until we tell you the trial is over.']],
    ['Your books are your responsibility', ['Pedhi prepares bills, books and GST figures from what you enter. Have a chartered accountant check them before you file any return or pay any tax from them. Pedhi is not a tax adviser.']],
    ['Your data is yours', ['You can download it or ask us to delete it at any time. See the privacy page for what we keep and why.']],
    ['Fair use', ['Give each person their own login. Don’t enter other people’s details without a reason they would accept, don’t send unwanted messages through Pedhi, and don’t try to reach another shop’s data.']],
    ['Our limits', ['We work hard to keep your data safe and backed up. During the free trial, as far as the law allows, we are not liable for lost profit or for losses caused by relying on Pedhi alone.']],
    ['Ending it', ['You can stop at any time. We may stop the trial with at least 14 days’ notice, so you can download your data first.']],
  ]} />
}
