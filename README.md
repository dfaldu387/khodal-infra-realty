# Khodal Infra & Realty

A multi-tenant **agency fee, invoice and payment-reminder CRM** for property
brokerages. It replaces the usual three-tool workflow — Canva for invoices,
a spreadsheet or Zoho Books for the ledger, Notion for reminders — with one
system where a closed deal becomes an invoice, the invoice chases itself, and
marking it paid drops the dues to zero in the same transaction.

Next.js 15 (App Router) · TypeScript · Tailwind CSS v4 · shadcn/ui ·
PostgreSQL · Resend · npm workspaces.

---

## What it does

| Area | Detail |
| --- | --- |
| **Dashboard** | Fees billed, collected, outstanding, overdue count, recovery rate; the due-soon/overdue work queue; recent reminders and payments. |
| **Deals & dues ledger** | Table *and* Kanban board. Create a deal (builder, property, customer, sale/rent, fee, payment window, agent) with a live fee preview. Raise its invoice in one click. |
| **Properties & builders** | Listing directory with per-property and per-builder default fee rules that pre-fill new deals. |
| **Customers** | Profile, deal history, total billed/paid, and an explicit **No dues / ₹X due** indicator. |
| **Staff** | Invite teammates, change roles inline, deactivate, see fees closed and commission attribution. |
| **Invoices & reminders** | Branded PDF, Excel exports, reminder rules (T-3 / due / +2 / +7), full delivery log, **Send reminder now** and **Pause reminders**. |
| **Import center** | Drop a CSV or Excel file, map columns (guessed for you), preview, import. Bad rows are reported, not silently dropped. |
| **⌘K** | Search invoices, deals, customers and properties; jump anywhere; create records. |

### Roles

| Role | Reach |
| --- | --- |
| **Admin** | Everything in the tenant: settings, staff, deals, invoices, payments, exports. |
| **Accounts** | Invoices, payments, reminders and exports across the agency; reads the rest. |
| **Agent** | Their own deals and the invoices hanging off them, plus the shared directory. |

---

## Getting it running

### 1. Prerequisites

- Node 20.9+ (built and tested on Node 24)
- PostgreSQL 14+ (tested on 18), with a superuser login for the one-time setup
- Optional: a [Resend](https://resend.com) account for real email

### 2. Install

Run every command from the repository root.

```bash
npm install
```

### 3. Create the database

```bash
npm run db:setup
```

This connects as `postgres@localhost:5432`, creates the `khodal_infra` database
with its two roles, applies the migrations, and writes `DATABASE_URL` to
`apps/web/.env.local`. Use the standard `PGHOST`, `PGPORT`, `PGUSER` and
`PGPASSWORD` variables if your server differs.

The other settings in `apps/web/.env.local`:

| Variable | What it is |
| --- | --- |
| `NEXT_PUBLIC_APP_URL` | `http://localhost:3000` locally, your domain in production. An `https://` value also marks the session cookie secure. |
| `UPLOAD_DIR` | Where receipts are stored. Defaults to `apps/web/uploads`. Back it up along with the database. |
| `RESEND_API_KEY` | Resend → API Keys. Blank: reminders are logged as failed, and staff invites show a link to copy. |
| `RESEND_FROM_EMAIL` | A verified sender, e.g. `Khodal Infra & Realty <accounts@yourdomain.in>` |
| `CRON_SECRET` | Any long random string: `openssl rand -hex 32` |

To change the schema, add a file to `packages/db/migrations/`, run
`npm run db:migrate`, and update `packages/db/src/types.ts` to match.

### 4. Seed demo data (optional but recommended for a demo)

```bash
npm run seed            # add on top of what's there
npm run seed -- --reset # wipe this org's business rows first
```

This creates a sample agency with four users, four builders, ten properties,
eight customers and a spread of deals that land on **every** invoice state —
paid, partially paid, due soon, overdue, pending, and one with no invoice yet.
Sign-in details are printed at the end.

All seeded customer emails are `@example.com`, so a demo reminder run cannot
reach a real inbox.

### 5. Run it

```bash
npm run dev        # http://localhost:3000
npm run build      # production build
npm run typecheck  # every workspace
npm test           # integration tests; creates and removes its own test agencies
```

The first person to sign up at `/signup` creates a new agency and becomes its
admin. Everyone after that joins by invitation from **Staff**.

---

## Deploying

The app needs a PostgreSQL server and a persistent disk for `UPLOAD_DIR`.
Vercel's filesystem is not persistent, so receipts would need object storage
there; `apps/web/src/lib/receipts.ts` is the only file to change.

`apps/web/vercel.json` registers the reminder cron at **03:30 UTC = 09:00 IST**
(set the Vercel root directory to `apps/web`). Set `CRON_SECRET` in the host's
environment.

Anywhere else, any scheduler works:

```bash
curl -H "Authorization: Bearer $CRON_SECRET" https://your-domain/api/cron/reminders
```

Add `?dry=1` to see what *would* be sent without sending it.

---

## How the money is kept honest

This is the part worth reviewing closely.

**`balance_due` is never computed in application code.** Payments go through
one `SECURITY DEFINER` function, `record_payment()`, which:

1. takes `SELECT … FOR UPDATE` on the invoice row,
2. checks the caller's tenant and role,
3. rejects an amount above the outstanding balance,
4. inserts the payment,
5. re-sums *all* payments for that invoice and writes
   `amount_paid`, `balance_due`, `status` and `settled_at` in the same transaction,
6. closes the deal if the invoice is now settled,
7. writes an audit row.

The row lock serialises concurrent callers, so two staff members clicking
**Mark as Paid** at the same moment cannot double-count. This was verified
against Postgres 16 by firing ten concurrent full-balance payments at one
invoice: **one succeeded, nine were rejected as overpayment, one payment row
was written, and the balance landed at exactly zero.**

`payments` deliberately has **no `INSERT` policy** — direct writes are
impossible; the RPC is the only door.

**Reminders can't double-send.** Before emailing, the cron *claims* a row in
`reminder_logs` keyed `(invoice_id, rule_key, scheduled_for)` behind a unique
index. A retried, overlapping or double-scheduled run hits the duplicate key
and skips. Manual "Send reminder now" sets `is_manual = true`, which the
partial index ignores on purpose — staff can always chase again.

**Invoice numbers can't collide.** `next_invoice_number()` locks the
organization row while bumping the counter, and
`UNIQUE (organization_id, invoice_number)` backs it up.

**Statuses age on a schedule, not on read.** `refresh_invoice_statuses()` moves
`pending → due_soon → overdue` as the calendar advances. The cron runs it first
each morning, so `(organization_id, status, due_date)` stays a usable index
rather than something every query has to recompute.

### Row-Level Security

Every policy is anchored on `organization_id = auth_org_id()`, where
`auth_org_id()` is a `SECURITY DEFINER` function reading `profiles` by
`auth.uid()` — definer rights are what stop the profiles policy recursing into
itself. Role then narrows further: agents see only deals assigned to them and
the invoices attached to those deals.

The app connects as `khodal_app`, which owns the tables. For each signed-in
query it opens a transaction, switches to the restricted role `khodal_user` and
sets `app.user_id`, which `auth.uid()` reads. Only the cron job, account
handling and the seeder use the owner connection directly.

### Accounts

Passwords are hashed with scrypt. Sessions are random tokens in an HTTP-only
cookie, stored only as SHA-256 hashes, and last 30 days. Ten failed sign-ins
lock an account for five minutes. Changing a password (**My profile**) signs
out every other device. There is no email verification and no
forgotten-password flow yet.

---

## Project layout

```
apps/web/                   the Next.js app
  scripts/smoke-outputs.ts  renders a PDF + the three .xlsx files to ./tmp-out
  src/
    middleware.ts           sends signed-out visitors to /login
    app/
      (auth)/               login, signup, invite
      (app)/                dashboard, deals, invoices, properties, builders,
                            customers, staff, reminders, import, settings
      actions/              server actions (zod-validated, role-checked)
      api/                  cron, PDF, exports, import, receipts, search
    components/             shell, filters and other app components
    lib/
      db/                   per-request (RLS) and owner clients
      auth.ts               getSession / requireSession / requireRole
      session.ts            session cookie
      receipts.ts           receipt storage
      queries.ts            every server-side read
      pdf/ xlsx/ email/ import/
packages/ui/                @khodal/ui — shared React components (shadcn/ui)
packages/db/                @khodal/db
  migrations/               accounts → schema → functions → RLS
  scripts/                  db-setup, db-migrate, seed
  src/                      connection pool, query builder, accounts, types
  tests/                    integration tests
```

---

## Notes and gotchas

**The rupee glyph in PDFs.** PDFKit's built-in Helvetica is WinAnsi-encoded and
has no `₹` (U+20B9), so PDFs print `Rs. 25,000.00` — which is what the agency's
existing Canva invoices do anyway. To get the real symbol, drop
`NotoSans-Regular.ttf` and `NotoSans-Bold.ttf` into `apps/web/public/fonts/` and it is
picked up automatically, no code change. The web UI uses `₹` throughout.

**Excel dates are written at UTC midnight** on purpose. ExcelJS converts a JS
`Date` to an Excel serial through UTC, so a local midnight in IST (18:30 UTC the
previous day) printed every date one day early.

**Database types are hand-maintained** in `packages/db/src/types.ts`. Embedded
selects (`*, customer:customers(...)`) are cast to the joined types in
`lib/queries.ts` rather than inferred. A new embed also needs an entry in
`RELATIONS` in `packages/db/src/query.ts`.

**Importing deals needs customers first.** Deal rows are matched to existing
customers by phone, then name; unmatched rows are reported rather than guessed
into a new customer record.

**Payment-window default** lives on the organization (`Settings → Invoicing
defaults`) and is overridable per deal. A property or builder fee rule
pre-fills the deal form but never overrides what the user types.

---

## Checked before handover

- All four migrations applied cleanly to Postgres 16.
- Functional pass over the money path: fee auto-calc, invoice numbering
  (`KIR/1`, `KIR/2`), partial payment, overpayment rejection, full settlement,
  deal auto-close, reminder idempotency, status ageing, dashboard aggregates.
- Ten-way concurrent payment race: exactly one winner.
- `tsc --noEmit` clean; `next build` green across all 22 routes.
- Invoice PDF and all three `.xlsx` exports rendered and inspected.
