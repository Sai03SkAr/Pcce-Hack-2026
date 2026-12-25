// Real WhatsApp through Twilio or Meta's Cloud API. With neither configured, messages only go to the in-app simulator.
const GRAPH = 'https://graph.facebook.com/v23.0'

export const twilioEnabled = () => !!(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN)
export const metaEnabled = () => !!(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID)
/** Twilio wins when both are set: it needs no public link, so it keeps working when a tunnel URL changes. */
export const waProvider = () => (twilioEnabled() ? 'twilio' : metaEnabled() ? 'meta' : null)
export const waEnabled = () => !!waProvider()

/** Twilio's sandbox number unless a registered sender is configured. */
export const twilioFrom = () => process.env.TWILIO_WHATSAPP_FROM || '+14155238886'
export const twilioAuth = () => 'Basic ' + Buffer.from(`${process.env.TWILIO_ACCOUNT_SID}:${process.env.TWILIO_AUTH_TOKEN}`).toString('base64')
export const twilioApi = (path: string) => `https://api.twilio.com/2010-04-01/Accounts/${process.env.TWILIO_ACCOUNT_SID}${path}`

// WhatsApp via Twilio takes at most 1600 characters a message: split a long brief at line breaks.
function chunks(body: string, max = 1500) {
  const out: string[] = []
  let cur = ''
  for (const line of body.split('\n')) {
    if ((cur + '\n' + line).length > max && cur) { out.push(cur); cur = line }
    else cur = cur ? cur + '\n' + line : line
  }
  if (cur) out.push(cur)
  return out.map((c) => c.slice(0, 1600))
}

/** Plain text works inside the 24-hour window after the person last wrote; outside it WhatsApp requires an approved template. */
export async function sendText(to: string, body: string) {
  const provider = waProvider()
  if (!provider) return { sent: false as const, reason: 'WhatsApp is not configured' }
  const digits = to.replace(/\D/g, '')
  if (provider === 'twilio') {
    for (const part of chunks(body)) {
      const r = await fetch(twilioApi('/Messages.json'), {
        method: 'POST', signal: AbortSignal.timeout(20_000),
        headers: { Authorization: twilioAuth(), 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ From: `whatsapp:${twilioFrom()}`, To: `whatsapp:+${digits}`, Body: part }),
      })
      if (!r.ok) {
        console.error('twilio send failed', r.status, (await r.text()).slice(0, 300))
        return { sent: false as const, reason: `Twilio returned ${r.status}` }
      }
    }
    return { sent: true as const }
  }
  const r = await fetch(`${GRAPH}/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ messaging_product: 'whatsapp', to: digits, type: 'text', text: { body: body.slice(0, 4096), preview_url: false } }),
  })
  if (!r.ok) {
    const err = await r.text()
    console.error('whatsapp send failed', r.status, err)
    return { sent: false as const, reason: `WhatsApp returned ${r.status}` }
  }
  return { sent: true as const }
}
