import 'server-only'
import { cache } from 'react'
import { cookies } from 'next/headers'
import { createSession, deleteSession, findSessionUser, SESSION_DAYS } from '@khodal/db/accounts'
import { SESSION_COOKIE } from '@/lib/session-cookie'

/** The signed-in account, checked against the database. Deduped per request. */
export const currentUser = cache(async () => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value
  return token ? findSessionUser(token) : null
})

export async function startSession(userId: string) {
  const token = await createSession(userId)
  ;(await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: (process.env.NEXT_PUBLIC_APP_URL ?? '').startsWith('https://'),
    path: '/',
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  })
}

export async function endSession() {
  const store = await cookies()
  const token = store.get(SESSION_COOKIE)?.value
  if (token) await deleteSession(token)
  store.delete(SESSION_COOKIE)
}
