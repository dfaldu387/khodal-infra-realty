import 'server-only'
import { currentUser } from '@/lib/session'
import { DbClient } from '@khodal/db'

/** Request-scoped client. Runs as the signed-in user, so RLS applies. */
export async function createClient() {
  const user = await currentUser()
  return new DbClient({ kind: 'user', id: user?.id ?? null })
}
