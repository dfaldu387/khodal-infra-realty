/**
 * Check the mail transport without touching invoices or reminder logs.
 *
 *   npm run mail:test -w @khodal/web                  # connect + authenticate only
 *   npm run mail:test -w @khodal/web -- you@gmail.com # also send one test message
 *
 * Reads apps/web/.env.local. Never put credentials on the command line —
 * SMTP_PASS belongs in .env.local, which is gitignored.
 */
import path from 'node:path'
import { config } from 'dotenv'

config({ path: path.join(__dirname, '..', '.env.local') })

async function main() {
  const { verifyTransport, sendEmail } = await import('../src/lib/email/mailer')

  const host = process.env.SMTP_HOST
  const user = process.env.SMTP_USER
  console.log('\n  transport :', host ? `SMTP ${host}:${process.env.SMTP_PORT ?? 587}` :
    process.env.RESEND_API_KEY ? 'Resend' : 'none configured')
  if (host) {
    console.log('  user      :', user ?? '(missing)')
    console.log('  password  :', process.env.SMTP_PASS ? 'set' : '(missing)')
    console.log('  from      :', process.env.SMTP_FROM || user || '(missing)')
  }

  const v = await verifyTransport()
  console.log('\n  verify    :', v.ok ? `OK — ${v.id}` : `FAILED — ${v.error}`)
  if (!v.ok) process.exit(1)

  const to = process.argv[2]
  if (!to) {
    console.log('\n  Pass an address to send a real test message.\n')
    return
  }

  const res = await sendEmail({
    to,
    subject: 'Khodal Infra & Realty — mail transport test',
    html: '<p>If you can read this, the app can send mail.</p>',
    text: 'If you can read this, the app can send mail.',
  })
  console.log('  send      :', res.ok ? `OK — ${res.id}` : `FAILED — ${res.error}`)
  console.log('')
  if (!res.ok) process.exit(1)
}

main().catch((e) => {
  console.error('  error     :', e instanceof Error ? e.message : e)
  process.exit(1)
})
