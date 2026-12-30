import { Pool, type PoolClient } from 'pg'

const globalForPool = globalThis as unknown as { khodalPool?: Pool }

/** One pool per process; stashed on globalThis so dev hot reloads reuse it. */
export function getPool(): Pool {
  if (!globalForPool.khodalPool) {
    const connectionString = process.env.DATABASE_URL
    if (!connectionString) throw new Error('DATABASE_URL is not set')

    const pool = new Pool({
      connectionString,
      max: Number(process.env.DATABASE_POOL_MAX ?? 10),
      connectionTimeoutMillis: 10_000,
      // The app reasons about "today" in UTC, so current_date must too.
      options: '-c timezone=UTC',
    })
    // An idle connection dropping must not take the process down.
    pool.on('error', (err) => console.error('[db] idle client error', err.message))
    globalForPool.khodalPool = pool
  }
  return globalForPool.khodalPool
}

/**
 * Who a query runs as.
 *  - `owner`: the app's own connection. Bypasses row-level security.
 *  - `user`:  the restricted role, with auth.uid() resolving to `id`.
 *             A null id is a signed-out caller, who sees nothing.
 */
export type Actor = { kind: 'owner' } | { kind: 'user'; id: string | null }

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

/** Runs `fn` in one transaction as `actor`. Role and id reset at commit. */
export async function withActor<T>(actor: Actor, fn: (client: PoolClient) => Promise<T>): Promise<T> {
  let begin = 'begin'
  if (actor.kind === 'user') {
    if (actor.id !== null && !UUID.test(actor.id)) throw new Error('Invalid user id')
    begin = `begin; set local role khodal_user; set local app.user_id = '${actor.id ?? ''}'`
  }

  const client = await getPool().connect()
  let broken: Error | undefined
  try {
    await client.query(begin)
    const result = await fn(client)
    await client.query('commit')
    return result
  } catch (err) {
    // If the rollback fails too, the connection may still hold the role:
    // discard it rather than hand it to the next request.
    await client.query('rollback').catch((e: Error) => { broken = e })
    throw err
  } finally {
    client.release(broken)
  }
}
