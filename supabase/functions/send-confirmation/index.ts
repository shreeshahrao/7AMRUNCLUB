// Emails a runner from 7amrunclubmangalore@gmail.com once an admin verifies their registration.
// Called only by the confirmation-queue cron job (migration 20261206140000) with the shared
// x-hook-secret; each call claims and emails exactly one queued runner, so emails go out one at a
// time, at least 5 seconds apart. Sends over Gmail SMTP on port 465 (Edge Functions block 25 and
// 587). Secrets: GMAIL_USER, GMAIL_APP_PASSWORD. The email carries the runner's check-in QR
// (migration 20261209160000) as an inline image, the same code as on their race pass.
// It also sends the "your registration was cancelled" reply (migration 20261210120000) when a
// runner who got this email is later rejected or deleted, from the same queue.
import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'npm:@supabase/supabase-js@2'
import nodemailer from 'npm:nodemailer@6'
import QRCode from 'npm:qrcode@1'

const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
const GMAIL_USER = Deno.env.get('GMAIL_USER') ?? '7amrunclubmangalore@gmail.com'

const transport = nodemailer.createTransport({
  host: 'smtp.gmail.com',
  port: 465,
  secure: true,
  // Google shows the App Password in groups of four; drop the spaces (and any pasted newline).
  auth: { user: GMAIL_USER, pass: (Deno.env.get('GMAIL_APP_PASSWORD') ?? '').replace(/\s+/g, '') },
})

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

// "2026-12-07" -> "Sun, 7 Dec 2026"; "06:30:00" -> "6:30 AM" (the run's own local date and time).
function longDate(d: string) {
  const [y, m, day] = d.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, day)).toLocaleDateString('en-IN', {
    weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
  })
}
function clock(t: string) {
  const [h, min] = t.split(':').map(Number)
  return `${h % 12 || 12}:${String(min).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json(405, { error: 'method' })

  const { data: secret } = await supabase.rpc('confirm_hook_secret')
  if (!secret || req.headers.get('x-hook-secret') !== secret) return json(401, { error: 'unauthorized' })

  // Claim the next queued runner (oldest first). The database stamps the row as it hands it out, so
  // nobody is emailed twice, and refuses while the last email is under 5 seconds old.
  const { data: claimed, error: claimError } = await supabase.rpc('claim_next_confirmation')
  if (claimError) return json(500, { error: 'claim failed' })
  const reg = (claimed as { id: string; user_id: string; full_name: string; distance_km: number; event_id: string }[] | null)?.[0]
  if (!reg) return sendNextNotice() // no confirmation waiting: a cancellation, if one is
  const id = reg.id

  // On failure: un-stamp it and wait 10 minutes before the next try (the queue stops after 5 tries).
  const release = () =>
    supabase
      .from('registrations')
      .update({ confirmation_sent_at: null, confirmation_next_try_at: new Date(Date.now() + 10 * 60_000).toISOString() })
      .eq('id', id)

  try {
    const [{ data: ev }, { data: profile }, { data: checkin }] = await Promise.all([
      supabase
        .from('events')
        .select('title, event_date, start_time, meeting_point, map_url, fee_inr')
        .eq('id', reg.event_id)
        .single(),
      supabase.from('profiles').select('email').eq('id', reg.user_id).maybeSingle(),
      supabase.from('registrations').select('checkin_token').eq('id', id).maybeSingle(),
    ])
    let to = profile?.email as string | null | undefined
    if (!to) to = (await supabase.auth.admin.getUserById(reg.user_id)).data.user?.email
    if (!ev || !to) throw new Error(`missing ${!ev ? 'event' : 'email'}`)

    const name = esc(reg.full_name.split(' ')[0] || reg.full_name)
    const title = esc(ev.title)
    const date = longDate(ev.event_date)
    const time = clock(String(ev.start_time))
    const place = esc(ev.meeting_point ?? '')
    const map =
      ev.map_url?.trim() || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(ev.meeting_point ?? '')}`

    // Gmail drops data: images, so the QR goes as an attachment the HTML points at (cid:).
    // Same text as the race pass QR: the prefix, then the code. Paid runs only, like the site.
    const token = ev.fee_inr > 0 ? (checkin?.checkin_token as string | undefined) : undefined
    const qrPng = token
      ? await QRCode.toBuffer(`7AMRUN-CHECKIN:${token}`, { type: 'png', width: 480, margin: 2, errorCorrectionLevel: 'M' })
      : null
    const qrBlock = qrPng
      ? `<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;margin:0 0 20px;border:1px solid #ededed;border-radius:10px"><tr><td align="center" style="padding:20px">
<p style="margin:0 0 4px;color:#8a8a8a;font-size:12px;letter-spacing:2px;text-transform:uppercase">Check-in QR</p>
<p style="margin:0 0 14px;color:#2b2b2b;font-size:15px">Show this at the start line to mark your attendance.</p>
<img src="cid:checkin-qr" width="220" height="220" alt="Your check-in QR code" style="display:block;width:220px;height:220px">
<p style="margin:14px 0 0;color:#8a8a8a;font-size:12px">It's also on your race pass at 7amrunclub.sketchxflow.com.</p>
</td></tr></table>`
      : ''

    const row = (label: string, value: string) =>
      `<tr><td style="padding:6px 0;color:#8a8a8a;font-size:13px;width:110px">${label}</td><td style="padding:6px 0;color:#2b2b2b;font-size:15px">${value}</td></tr>`

    const html = `<!doctype html><html><body style="margin:0;background:#f2f2f2;font-family:Helvetica,Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f2f2f2;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border:1px solid #d9d9d9;border-radius:12px">
<tr><td style="background:#2b2b2b;border-radius:12px 12px 0 0;padding:20px 28px;color:#ffffff;font-size:13px;letter-spacing:3px;font-weight:bold">7AM RUN CLUB</td></tr>
<tr><td style="padding:28px">
<p style="margin:0 0 6px;color:#8a8a8a;font-size:12px;letter-spacing:2px;text-transform:uppercase">Registration confirmed</p>
<h1 style="margin:0 0 16px;color:#2b2b2b;font-size:24px">You're in, ${name}!</h1>
<p style="margin:0 0 20px;color:#555555;font-size:15px;line-height:1.5">Your payment is verified and your spot for <b>${title}</b> is confirmed.</p>
<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-top:1px solid #ededed;border-bottom:1px solid #ededed;margin-bottom:20px">
${row('Run', title)}
${row('Date', date)}
${row('Start', time)}
${row('Distance', `${reg.distance_km} km`)}
${place ? row('Meet at', `${place}<br><a href="${esc(map)}" style="color:#555555;font-size:13px">Open in Google Maps ↗</a>`) : ''}
</table>
${qrBlock}
<p style="margin:0 0 4px;color:#2b2b2b;font-size:15px">See you at the start line at ${time}.</p>
<p style="margin:0;color:#8a8a8a;font-size:13px">— Team 7AM Run Club</p>
</td></tr></table>
<p style="color:#8a8a8a;font-size:12px;margin:16px 0 0">Instagram: <a href="https://www.instagram.com/7amrunclub/" style="color:#8a8a8a">@7amrunclub</a></p>
</td></tr></table></body></html>`

    const text = `You're in, ${reg.full_name}!\n\nYour payment is verified and your spot for ${ev.title} is confirmed.\n\nDate: ${date}\nStart: ${time}\nDistance: ${reg.distance_km} km${ev.meeting_point ? `\nMeet at: ${ev.meeting_point}\nMap: ${map}` : ''}${qrPng ? '\n\nShow your check-in QR (attached, and on your race pass at 7amrunclub.sketchxflow.com) at the start line.' : ''}\n\nSee you at the start line at ${time}.\n— Team 7AM Run Club`

    const subject = `You're confirmed — ${ev.title} · ${date}`
    const info = await transport.sendMail({
      from: `"7AM Run Club" <${GMAIL_USER}>`,
      to,
      subject,
      text,
      html,
      attachments: qrPng ? [{ filename: 'check-in-qr.png', content: qrPng, contentType: 'image/png', cid: 'checkin-qr' }] : [],
    })
    // Kept so a later cancellation can reply in this thread (fails quietly before the migration).
    await supabase.from('registrations').update({ confirmation_message_id: info.messageId ?? null, confirmation_subject: subject }).eq('id', id)
    return json(200, { sent: true })
  } catch (e) {
    await release() // so it can be sent again
    // Length only (never the value): an App Password is 16 letters once spaces are dropped.
    const pwLen = (Deno.env.get('GMAIL_APP_PASSWORD') ?? '').replace(/\s+/g, '').length
    console.error('send-confirmation failed', id, `app-password length ${pwLen}`, e instanceof Error ? e.message : e)
    return json(500, { error: 'send failed' })
  }
})

interface Notice {
  id: string
  user_id: string
  full_name: string
  event_title: string
  event_date: string
  start_time: string | null
  reply_to_message_id: string | null
  reply_to_subject: string | null
}

/**
 * "Your registration was cancelled": a short, plain reply in the thread of the runner's confirmation
 * email. Queued by the database only for a runner who got that email and was then rejected or
 * deleted before the run; claimed one at a time like confirmations.
 */
async function sendNextNotice() {
  const { data: claimed, error: claimError } = await supabase.rpc('claim_next_notice')
  if (claimError) return json(200, { skipped: true }) // e.g. before the migration has run
  const n = (claimed as Notice[] | null)?.[0]
  if (!n) return json(200, { skipped: true })
  try {
    let to = (await supabase.from('profiles').select('email').eq('id', n.user_id).maybeSingle()).data?.email as string | null | undefined
    if (!to) to = (await supabase.auth.admin.getUserById(n.user_id)).data.user?.email
    if (!to) throw new Error('missing email')

    const date = longDate(n.event_date)
    const first = n.full_name.split(' ')[0] || n.full_name
    // Same subject as the confirmation (rebuilt for ones sent before it was stored), so it threads.
    const original = n.reply_to_subject ?? `You're confirmed — ${n.event_title} · ${date}`
    const text = `Hi ${first},\n\nAn update on your registration for ${n.event_title} on ${date}: it has been cancelled, so your spot is no longer confirmed.\n\nIf you think this is a mistake, just reply to this email or message us on WhatsApp.\n\n— Team 7AM Run Club`
    const html = `<div style="font-family:Helvetica,Arial,sans-serif;font-size:15px;line-height:1.5;color:#2b2b2b">
<p>Hi ${esc(first)},</p>
<p>An update on your registration for <b>${esc(n.event_title)}</b> on ${date}: it has been cancelled, so your spot is no longer confirmed.</p>
<p>If you think this is a mistake, just reply to this email or message us on WhatsApp.</p>
<p style="color:#8a8a8a">— Team 7AM Run Club</p></div>`

    await transport.sendMail({
      from: `"7AM Run Club" <${GMAIL_USER}>`,
      to,
      subject: `Re: ${original}`,
      text,
      html,
      ...(n.reply_to_message_id ? { inReplyTo: n.reply_to_message_id, references: n.reply_to_message_id } : {}),
    })
    return json(200, { sent: 'cancellation' })
  } catch (e) {
    await supabase
      .from('registration_notices')
      .update({ sent_at: null, next_try_at: new Date(Date.now() + 10 * 60_000).toISOString() })
      .eq('id', n.id)
    console.error('cancellation notice failed', n.id, e instanceof Error ? e.message : e)
    return json(500, { error: 'send failed' })
  }
}
