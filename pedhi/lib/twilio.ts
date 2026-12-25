// WhatsApp through Twilio. Messages come in two ways, and both end up here:
// - polling: the server asks Twilio for new messages every few seconds, so no public link or tunnel is needed;
// - the /api/twilio webhook, when Pedhi is on a fixed public address.
// Each message id is recorded, so a message seen by both is handled once.
import { one, run } from './db'
import { L, nowTs } from './format'
import { handleInbound } from './ingest'
import { ready } from './seed'
import { userByPhone } from './session'
import { sendText, twilioApi, twilioAuth, twilioEnabled, twilioFrom } from './whatsapp'

type Media = { url: string; type: string }

/** A WhatsApp voice note to text with Whisper on Groq. Hinglish shop words in the prompt help it spell them right. */
export async function transcribe(media: Media) {
  if (!process.env.GROQ_API_KEY) throw new Error('voice notes need GROQ_API_KEY')
  const audio = await fetch(media.url, { headers: { Authorization: twilioAuth() }, signal: AbortSignal.timeout(20_000) })
  if (!audio.ok) throw new Error(`could not download the voice note (${audio.status})`)
  const form = new FormData()
  form.append('file', new Blob([await audio.arrayBuffer()], { type: media.type }), 'note.ogg')
  form.append('model', process.env.GROQ_WHISPER_MODEL || 'whisper-large-v3')
  form.append('prompt', 'Hinglish shop talk: bill, udhaar, bori, bag, cement, sariya, UPI, cash, aaya, kitna, haan.')
  const r = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
    method: 'POST', body: form, headers: { Authorization: `Bearer ${process.env.GROQ_API_KEY}` }, signal: AbortSignal.timeout(30_000),
  })
  if (!r.ok) throw new Error(`Whisper ${r.status}: ${(await r.text()).slice(0, 200)}`)
  return String((await r.json()).text ?? '').trim()
}

/** One message from a phone: only the business's own people get an answer; everyone else is ignored. */
export async function twilioInbound(sid: string, from: string, body: string, media?: Media) {
  await ready()
  if (await one('SELECT 1 FROM wa_seen WHERE sid=?', [sid])) return 'seen'
  await run('INSERT INTO wa_seen (sid, ts) VALUES (?,?)', [sid, nowTs()])
  const u = await userByPhone(from.replace(/\D/g, ''))
  if (!u) return 'unknown number'
  let text = body.trim(), heard = ''
  if (media?.type.startsWith('audio/')) {
    try {
      heard = text = await transcribe(media)
    } catch (e) {
      console.error('voice note failed', e)
      await sendText(u.phone, L(u.lang, 'Sorry, I could not hear that voice note. Please type it.', 'Maaf kijiye, voice note samajh nahi aaya. Likh kar bhejo.'))
      return 'voice failed'
    }
  }
  if (!text) return 'empty'
  const r = await handleInbound(u, text)
  await sendText(u.phone, heard ? `🎤 “${heard}”\n\n${r.reply}` : r.reply)
  return r.kind
}

let since = Date.now(), busy = false
/** New messages sent to the Twilio number since this server started. Older history is never replayed. */
export async function pollTwilio() {
  if (busy || !twilioEnabled()) return
  busy = true
  try {
    const qs = new URLSearchParams({ To: `whatsapp:${twilioFrom()}`, PageSize: '20' })
    const r = await fetch(twilioApi(`/Messages.json?${qs}`), { headers: { Authorization: twilioAuth() }, signal: AbortSignal.timeout(15_000) })
    if (!r.ok) throw new Error(`Twilio list ${r.status}: ${(await r.text()).slice(0, 200)}`)
    const msgs = ((await r.json()).messages ?? []) as any[]
    const fresh = msgs.filter((m) => m.direction === 'inbound' && Date.parse(m.date_created) >= since - 5000).reverse() // oldest first
    for (const m of fresh) {
      let media: Media | undefined
      if (+m.num_media > 0) {
        const list = await fetch(twilioApi(`/Messages/${m.sid}/Media.json`), { headers: { Authorization: twilioAuth() } }).then((x) => x.json())
        const first = list.media_list?.[0]
        if (first) media = { url: `https://api.twilio.com${String(first.uri).replace(/\.json$/, '')}`, type: first.content_type }
      }
      await twilioInbound(m.sid, m.from, m.body ?? '', media).catch((e) => console.error('twilio inbound failed', e))
    }
  } catch (e) {
    console.error('twilio poll failed', e instanceof Error ? e.message : e)
  } finally {
    busy = false
  }
}
