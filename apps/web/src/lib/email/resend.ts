import 'server-only'
import { Resend } from 'resend'

export type SendResult = { ok: true; id: string } | { ok: false; error: string }

let client: Resend | null = null

function getClient(): Resend | null {
  if (client) return client
  const key = process.env.RESEND_API_KEY
  if (!key) return null
  client = new Resend(key)
  return client
}

export async function sendEmail(params: {
  to: string
  subject: string
  html: string
  text?: string
  replyTo?: string
}): Promise<SendResult> {
  const resend = getClient()
  const from = process.env.RESEND_FROM_EMAIL

  if (!resend || !from) {
    // Keeps local development usable without a Resend account: the send
    // is logged and recorded as failed rather than throwing.
    console.warn('[email] RESEND_API_KEY / RESEND_FROM_EMAIL missing — not sending', {
      to: params.to, subject: params.subject,
    })
    return { ok: false, error: 'Email is not configured (RESEND_API_KEY missing)' }
  }

  try {
    const { data, error } = await resend.emails.send({
      from,
      to: params.to,
      subject: params.subject,
      html: params.html,
      text: params.text,
      replyTo: params.replyTo ?? process.env.RESEND_REPLY_TO,
    })

    if (error) return { ok: false, error: error.message }
    return { ok: true, id: data?.id ?? 'unknown' }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Unknown send failure' }
  }
}
