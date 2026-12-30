import 'server-only'
import nodemailer, { type Transporter } from 'nodemailer'
import { Resend } from 'resend'

export type SendResult = { ok: true; id: string } | { ok: false; error: string }

/* ---------------------------------------------------------------------
 * Two transports, picked at runtime:
 *
 *   SMTP   — set SMTP_HOST / SMTP_USER / SMTP_PASS. Works with Gmail
 *            (smtp.gmail.com:587) using a Google App Password, which
 *            requires 2-Step Verification on the account. Gmail rewrites
 *            the From header to the authenticated mailbox, so SMTP_FROM
 *            has to use that same address or the display name is all
 *            that survives.
 *   Resend — set RESEND_API_KEY / RESEND_FROM_EMAIL.
 *
 * SMTP wins when both are configured. With neither, a send is logged and
 * recorded as failed rather than throwing, so local development and demo
 * runs stay usable without any mail account.
 * ------------------------------------------------------------------- */

let smtp: Transporter | null = null
let resend: Resend | null = null

function smtpTransport(): Transporter | null {
  if (smtp) return smtp
  const host = process.env.SMTP_HOST
  const user = process.env.SMTP_USER
  const pass = process.env.SMTP_PASS
  if (!host || !user || !pass) return null

  const port = Number(process.env.SMTP_PORT ?? 587)
  smtp = nodemailer.createTransport({
    host,
    port,
    // 465 is implicit TLS; 587 starts plaintext and upgrades, so demand
    // the upgrade rather than silently sending credentials in the clear.
    secure: port === 465,
    requireTLS: port !== 465,
    auth: { user, pass },
  })
  return smtp
}

function resendClient(): Resend | null {
  if (resend) return resend
  const key = process.env.RESEND_API_KEY
  if (!key) return null
  resend = new Resend(key)
  return resend
}

export async function sendEmail(params: {
  to: string
  subject: string
  html: string
  text?: string
  replyTo?: string
}): Promise<SendResult> {
  const replyTo = params.replyTo ?? process.env.RESEND_REPLY_TO ?? process.env.SMTP_REPLY_TO

  // ---------------------------------------------------------------- SMTP
  const transport = smtpTransport()
  if (transport) {
    // Gmail only honours a From whose address matches the login, so fall
    // back to the authenticated mailbox when SMTP_FROM is not given.
    const from = process.env.SMTP_FROM || process.env.SMTP_USER!
    try {
      const info = await transport.sendMail({
        from,
        to: params.to,
        subject: params.subject,
        html: params.html,
        text: params.text,
        replyTo,
      })
      return { ok: true, id: info.messageId }
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'SMTP send failed' }
    }
  }

  // -------------------------------------------------------------- Resend
  const client = resendClient()
  const from = process.env.RESEND_FROM_EMAIL
  if (client && from) {
    try {
      const { data, error } = await client.emails.send({
        from,
        to: params.to,
        subject: params.subject,
        html: params.html,
        text: params.text,
        replyTo,
      })
      if (error) return { ok: false, error: error.message }
      return { ok: true, id: data?.id ?? 'unknown' }
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Unknown send failure' }
    }
  }

  // ------------------------------------------------------- not configured
  console.warn('[email] no transport configured — not sending', {
    to: params.to, subject: params.subject,
  })
  return { ok: false, error: 'Email is not configured (set SMTP_* or RESEND_API_KEY)' }
}

/** Opens a connection and authenticates, without sending anything. */
export async function verifyTransport(): Promise<SendResult> {
  const transport = smtpTransport()
  if (!transport) {
    return resendClient()
      ? { ok: true, id: 'resend (no connection test available)' }
      : { ok: false, error: 'No transport configured' }
  }
  try {
    await transport.verify()
    return { ok: true, id: `smtp ${process.env.SMTP_HOST}:${process.env.SMTP_PORT ?? 587}` }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'SMTP verify failed' }
  }
}
