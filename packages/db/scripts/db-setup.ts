/**
 * One-time setup on a PostgreSQL 14+ server: creates the app's database and
 * its two roles, writes DATABASE_URL to apps/web/.env.local, and applies migrations.
 *
 *   npm run db:setup
 *
 * Connects as a superuser. Override with the standard PGHOST, PGPORT, PGUSER
 * and PGPASSWORD variables; the defaults are postgres@localhost:5432.
 *
 *   khodal_app   the app's login; owns the khodal_infra database
 *   khodal_user  no login; the restricted role signed-in requests run as
 */
import { randomBytes } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { Client } from 'pg'
import path from 'node:path'
import { ENV_FILE, WEB_DIR } from './env'
import { migrate } from './db-migrate'

const DB = 'khodal_infra'

async function main() {
  if (process.env.DATABASE_URL) {
    console.log('  DATABASE_URL is already set; applying migrations only.')
    return migrate(process.env.DATABASE_URL)
  }

  const host = process.env.PGHOST ?? 'localhost'
  const port = Number(process.env.PGPORT ?? 5432)
  const admin = new Client({
    host, port,
    user: process.env.PGUSER ?? 'postgres',
    password: process.env.PGPASSWORD,
    database: 'postgres',
  })
  await admin.connect()

  try {
    const { rows } = await admin.query(
      `select 'role ' || rolname as name from pg_roles where rolname in ('khodal_app', 'khodal_user')
       union all select 'database ' || datname from pg_database where datname = $1`, [DB])
    if (rows.length) {
      throw new Error(`already exists on this server: ${rows.map((r) => r.name).join(', ')}.
  Set DATABASE_URL in ${ENV_FILE} to use it, or remove it yourself first.`)
    }

    const password = randomBytes(24).toString('hex')
    await admin.query(`create role khodal_user nologin`)
    await admin.query(`create role khodal_app login password '${password}'`)
    await admin.query(`grant khodal_user to khodal_app`)
    await admin.query(`create database ${DB} owner khodal_app encoding 'UTF8' template template0`)
    await admin.query(`revoke connect on database ${DB} from public`)

    const url = `postgresql://khodal_app:${password}@${host}:${port}/${DB}`
    const env = existsSync(ENV_FILE) ? readFileSync(ENV_FILE, 'utf8') : readFileSync(path.join(WEB_DIR, '.env.example'), 'utf8')
    const line = `DATABASE_URL=${url}`
    writeFileSync(ENV_FILE, /^DATABASE_URL=.*$/m.test(env)
      ? env.replace(/^DATABASE_URL=.*$/m, line)
      : `${line}\n${env}`)
    console.log(`  + database ${DB} on ${host}:${port}; DATABASE_URL written to ${ENV_FILE}`)
    await migrate(url)
  } finally {
    await admin.end()
  }
}

main().catch((err) => {
  console.error(`\n  setup failed: ${err.message || err.code}`)
  if (err.code === '28P01' || /password/i.test(err.message)) {
    console.error('  Set PGPASSWORD to the postgres user\'s password and try again.')
  }
  process.exit(1)
})
