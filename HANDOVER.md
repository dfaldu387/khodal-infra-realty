# Khodal Infra & Realty — handover package

Agency fee, invoice and payment-reminder CRM.
Next.js 15 (App Router) · TypeScript · Tailwind v4 · shadcn/ui · PostgreSQL · Resend.

## What is in here

| Path | What it is |
|---|---|
| `apps/web/` | The Next.js app (routes, server actions, components, PDF/Excel/email generators) |
| `packages/ui/` | Shared React components |
| `packages/db/` | PostgreSQL migrations, setup and seed scripts, data access, accounts, tests |
| `apps/web/public/brand/` | Agency logo assets |
| `apps/web/.env.example` | Every environment variable the app reads |
| `README.md` | Full setup, architecture and gotchas |

## What is NOT in here, on purpose

- `apps/web/.env.local` — **secrets. Not shipped.** `npm run db:setup` creates it.
- `node_modules/`, `.next/` — run `npm install` and `npm run build`.
- `apps/web/uploads/` — payment receipts. Private customer documents.

## Getting it running

```bash
npm install
npm run db:setup                # needs a PostgreSQL superuser; see README
npm run seed -- --reset         # optional: demo data
npm run dev
```

Demo login after seeding: `harsh@khodalinfra.example.com` / `FeePulse#2026`
(override with `SEED_PASSWORD`). All seeded addresses are `@khodalinfra.example.com`
so a reminder run can never reach a real inbox.

## Required environment variables

All are listed in `apps/web/.env.example`. Two need care:

- `DATABASE_URL` — **server only**, owns the database and bypasses RLS. Never expose to the browser.
- `CRON_SECRET` — long random string. `/api/cron/reminders` requires
  `Authorization: Bearer <CRON_SECRET>`; the daily sweep is idempotent and will not
  double-send if a run is retried.

## Before going live

- Run `npm run db:setup` (new server) or `npm run db:migrate` (existing database).
- Set the env vars in the hosting provider.
- Schedule `/api/cron/reminders` daily (09:00 IST) with the bearer token.
- Leave `RESEND_API_KEY` unset in any non-production environment: reminders are then
  recorded as failed rather than actually emailed.

## Deployment pipeline — confirm before building

This repo has **no `build-local.sh`**. Per the team rule, do not improvise a build or
deploy pipeline and do not use AWS CodeBuild. Check with Hardik for the approved
build/deploy path before the first deployment.

A `vercel.json` is present from earlier development; treat it as a starting point to be
confirmed, not as the agreed deployment route.
