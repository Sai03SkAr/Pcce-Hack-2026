import { createHmac, timingSafeEqual } from 'node:crypto'
import { twilioInbound } from '@/lib/twilio'

// Twilio signs each webhook: base64 HMAC-SHA1 of the full URL plus every form field (sorted by name) with the auth token.
function signed(url: string, params: Record<string, string>, header: string | null) {
  const token = process.env.TWILIO_AUTH_TOKEN
  if (!token || !header) return false
  const data = url + Object.keys(params).sort().map((k) => k + params[k]).join('')
  const want = Buffer.from(createHmac('sha1', token).update(data).digest('base64')), got = Buffer.from(header)
  return want.length === got.length && timingSafeEqual(want, got)
}

export async function POST(req: Request) {
  const params = Object.fromEntries(new URLSearchParams(await req.text())) as Record<string, string>
  const u = new URL(req.url)
  const base = process.env.PUBLIC_URL || `${req.headers.get('x-forwarded-proto') ?? u.protocol.replace(':', '')}://${req.headers.get('x-forwarded-host') ?? req.headers.get('host') ?? u.host}`
  if (!signed(base + u.pathname + u.search, params, req.headers.get('x-twilio-signature'))) return new Response('Bad signature', { status: 401 })
  const media = +params.NumMedia > 0 ? { url: params.MediaUrl0, type: params.MediaContentType0 ?? '' } : undefined
  await twilioInbound(params.MessageSid, params.From ?? '', params.Body ?? '', media)
  // the reply goes out through the REST API, so the webhook answers with an empty TwiML document
  return new Response('<Response></Response>', { headers: { 'Content-Type': 'text/xml' } })
}
