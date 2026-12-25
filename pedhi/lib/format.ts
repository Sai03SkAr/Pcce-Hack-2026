// All business dates are IST calendar days stored as 'YYYY-MM-DD' text.
const IST = 5.5 * 3600e3

export const today = () => new Date(Date.now() + IST).toISOString().slice(0, 10)
/** Money as people type it: "₹1,250.50" → 1251. The books are in whole rupees. */
export const rupees = (s: string) => Math.round(parseFloat(s.replace(/[^\d.]/g, ''))) || 0
/** A typed number with decimals kept: quantities to 3 places, rates to 2. */
export const decimal = (s: string, places: number) => +(parseFloat(s.replace(/[^\d.]/g, '')) || 0).toFixed(places)
/** Stock counts are sums of decimals, so they are rounded after every step (0.1 + 0.2 must be 0.3). */
export const r3 = (n: number) => Math.round(n * 1000) / 1000
/** A line on a bill, in whole rupees. SQL does the same with ROUND(qty*price), so reports match the bills. */
export const lineAmount = (qty: number, rate: number) => Math.round(qty * rate)
/** Goods weighed or measured can be sold in parts; bags, boxes and pieces can't. */
export const loose = (unit: string) => /^(kgs?|kilo|gms?|grams?|g|quintal|qtl|tonn?e?s?|mt|l|lt|ltrs?|lit(re|er)s?|ml|m|mtrs?|met(re|er)s?|ft|feet|foot|sq\.? ?(ft|m)|cft|brass|yards?|gaj|dozen)$/i.test(unit.trim())
export function qtyProblem(it: { name: string; unit: string }, qty: number) {
  if (!Number.isFinite(qty) || qty <= 0) return `Enter a quantity above zero for ${it.name}.`
  if (!loose(it.unit) && !Number.isInteger(qty)) return `${it.name} is sold by the ${it.unit}, so the quantity must be a whole number.`
  return r3(qty) === qty ? null : 'Quantities can have up to 3 decimals.'
}
export const nowTs = () => new Date(Date.now() + IST).toISOString().slice(0, 19).replace('T', ' ')

export function addDays(day: string, n: number) {
  const d = new Date(day + 'T00:00:00Z')
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}
export const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(to + 'T00:00:00Z') - Date.parse(from + 'T00:00:00Z')) / 864e5)
export const weekday = (day: string) => new Date(day + 'T00:00:00Z').getUTCDay()

const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const WD_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export const fmtDay = (day: string) => `${+day.slice(8)} ${MON[+day.slice(5, 7) - 1]}`
export const fmtDayLong = (day: string) => `${WD[weekday(day)]}, ${fmtDay(day)}`
export const weekdayName = (day: string) => WD_LONG[weekday(day)]

export const inr = (n: number) => (n < 0 ? '−₹' : '₹') + Math.abs(Math.round(n || 0)).toLocaleString('en-IN')
/** A price per unit: paise are shown when there are any. */
export const rate = (n: number) => '₹' + n.toLocaleString('en-IN', { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })
export function inrShort(n: number) {
  const a = Math.abs(n || 0)
  const s = n < 0 ? '-' : ''
  if (a >= 1e7) return `${s}₹${(a / 1e7).toFixed(2)} Cr`
  if (a >= 1e5) return `${s}₹${(a / 1e5).toFixed(2)} L`
  if (a >= 1e3) return `${s}₹${(a / 1e3).toFixed(a >= 1e4 ? 0 : 1)}k`
  return `${s}₹${Math.round(a)}`
}
export const pct = (n: number) => `${n > 0 ? '+' : ''}${Math.round(n)}%`

export type Lang = 'en' | 'hi'
export const L = (lang: Lang, en: string, hi: string) => (lang === 'hi' ? hi : en)
