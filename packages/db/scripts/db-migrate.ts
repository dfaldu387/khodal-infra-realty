/**
 * Applies ../migrations in filename order. Each file runs in its own
 * transaction and is recorded, so re-running only applies what is new.
 *
 *   npm run db:migrate
 */
import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import { Client } from 'pg'
import './env'

const DIR = path.resolve(__dirname, '../migrations')

export async function migrate(connectionString: string) {
  const client = new Client({ connectionString })
  await client.connect()
  try {
    // One migrator at a time; released when the connection closes.
    await client.query(`select pg_advisory_lock(hashtext('khodal-migrations'))`)
    await client.query('create schema if not exists auth')
    await client.query(`create table if not exists auth.schema_migrations (
      name text primary key, applied_at timestamptz not null default now())`)

    const { rows } = await client.query('select name from auth.schema_migrations')
    const applied = new Set(rows.map((r) => r.name))
    const files = (await readdir(DIR)).filter((f) => f.endsWith('.sql')).sort()

    for (const file of files) {
      if (applied.has(file)) { console.log(`  = ${file}`); continue }
      const sql = await readFile(path.join(DIR, file), 'utf8')
      await client.query('begin')
      try {
        await client.query(sql)
        await client.query('insert into auth.schema_migrations (name) values ($1)', [file])
        await client.query('commit')
      } catch (err) {
        await client.query('rollback')
        throw new Error(`${file}: ${err instanceof Error ? err.message : err}`)
      }
      console.log(`  + ${file}`)
    }
  } finally {
    await client.end()
  }
}

if (require.main === module) {
  const url = process.env.DATABASE_URL
  if (!url) {
    console.error('DATABASE_URL is not set. Run `npm run db:setup` first.')
    process.exit(1)
  }
  migrate(url).catch((err) => { console.error(`\n  migration failed: ${err.message}`); process.exit(1) })
}
