import 'server-only'
import { DbClient } from '@khodal/db'

/**
 * Owner client. Bypasses RLS — only ever import this from a cron route, a
 * webhook, or a server-side admin action that has already established who
 * the caller is.
 */
export function createAdminClient() {
  return new DbClient({ kind: 'owner' })
}
