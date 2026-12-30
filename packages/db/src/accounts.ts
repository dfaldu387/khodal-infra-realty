import { createHash, randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from 'node:crypto'
import { getPool } from './pool'

/**
 * Accounts, passwords, sessions and invites. Everything here runs on the
 * owner connection against the `auth` schema, which the per-request role
 * cannot read. Framework-free, so the seed script can use it too.
 */

export const SESSION_DAYS = 30
const INVITE_DAYS = 7
const MAX_FAILED_LOGINS = 10
const LOCK_MINUTES = 5

const SCRYPT = { N: 2 ** 15, r: 8, p: 1 }

function derive(password: string, salt: Buffer, o: typeof SCRYPT, length = 32): Promise<Buffer> {
  const options: ScryptOptions = { ...o, maxmem: 256 * o.N * o.r }
  return new Promise((resolve, reject) =>
    scrypt(password.normalize('NFKC'), salt, length, options, (err, key) => (err ? reject(err) : resolve(key))))
}

/** scrypt$N$r$p$salt$key — parameters travel with the hash so they can be raised later. */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16)
  const key = await derive(password, salt, SCRYPT)
  return ['scrypt', SCRYPT.N, SCRYPT.r, SCRYPT.p, salt.toString('base64'), key.toString('base64')].join('$')
}

async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [scheme, N, r, p, salt, key] = stored.split('$')
  if (scheme !== 'scrypt' || !key) return false
  const expected = Buffer.from(key, 'base64')
  const actual = await derive(password, Buffer.from(salt, 'base64'),
    { N: Number(N), r: Number(r), p: Number(p) }, expected.length)
  return timingSafeEqual(actual, expected)
}

const newToken = () => randomBytes(32).toString('base64url')
const hashToken = (token: string) => createHash('sha256').update(token).digest('hex')
const normaliseEmail = (email: string) => email.trim().toLowerCase()

export class EmailTakenError extends Error {
  constructor() { super('That email already has an account.') }
}

/* ---------------------------------------------------------------- users */

/** handle_new_user() reads `meta` to create or join an organization. */
export async function createUser(params: {
  email: string
  password: string | null
  meta: { full_name: string; organization_name?: string; organization_id?: string; role?: string }
}): Promise<string> {
  const hash = params.password === null ? null : await hashPassword(params.password)
  try {
    const { rows } = await getPool().query(
      'insert into auth.users (email, password_hash, raw_user_meta_data) values ($1, $2, $3) returning id',
      [normaliseEmail(params.email), hash, JSON.stringify(params.meta)],
    )
    return rows[0].id
  } catch (err) {
    if ((err as { constraint?: string }).constraint === 'users_email_unique') throw new EmailTakenError()
    throw err
  }
}

export async function deleteUser(id: string) {
  await getPool().query('delete from auth.users where id = $1', [id])
}

let dummyHash: Promise<string> | null = null

/** Resolves to the user id, or a reason the sign-in was refused. */
export async function checkLogin(email: string, password: string):
  Promise<{ ok: true; userId: string } | { ok: false; reason: 'invalid' | 'locked' }> {
  const { rows: [user] } = await getPool().query(
    `select id, password_hash, coalesce(locked_until > now(), false) as locked
       from auth.users where email = $1`,
    [normaliseEmail(email)],
  )
  if (user?.locked) return { ok: false, reason: 'locked' }

  // Hash either way, so response time does not reveal which emails exist.
  dummyHash ??= hashPassword(newToken())
  const matches = await verifyPassword(password, user?.password_hash ?? await dummyHash)

  if (!user || !user.password_hash || !matches) {
    if (user) {
      await getPool().query(
        `update auth.users
            set failed_logins = case when failed_logins + 1 >= $2 then 0 else failed_logins + 1 end,
                locked_until  = case when failed_logins + 1 >= $2
                                     then now() + make_interval(mins => $3) else locked_until end
          where id = $1`,
        [user.id, MAX_FAILED_LOGINS, LOCK_MINUTES],
      )
    }
    return { ok: false, reason: 'invalid' }
  }

  await getPool().query(
    'update auth.users set failed_logins = 0, locked_until = null, last_sign_in_at = now() where id = $1',
    [user.id],
  )
  return { ok: true, userId: user.id }
}

/** Replaces the password and signs the account out everywhere, atomically. */
export async function setPassword(userId: string, password: string) {
  const hash = await hashPassword(password)
  await getPool().query(
    `with changed as (update auth.users set password_hash = $2 where id = $1 returning id)
     delete from auth.sessions where user_id in (select id from changed)`,
    [userId, hash],
  )
}

/* ------------------------------------------------------------- sessions */

export async function createSession(userId: string): Promise<string> {
  const token = newToken()
  await getPool().query('delete from auth.sessions where expires_at < now()')
  await getPool().query(
    `insert into auth.sessions (token_hash, user_id, expires_at)
     values ($1, $2, now() + make_interval(days => $3))`,
    [hashToken(token), userId, SESSION_DAYS],
  )
  return token
}

export async function findSessionUser(token: string): Promise<{ id: string; email: string } | null> {
  const { rows } = await getPool().query(
    `select u.id, u.email from auth.sessions s join auth.users u on u.id = s.user_id
      where s.token_hash = $1 and s.expires_at > now()`,
    [hashToken(token)],
  )
  return rows[0] ?? null
}

export async function deleteSession(token: string) {
  await getPool().query('delete from auth.sessions where token_hash = $1', [hashToken(token)])
}

/* -------------------------------------------------------------- invites */

/** Issues a fresh single-use token, replacing any earlier one. */
export async function issueInvite(userId: string): Promise<string> {
  const token = newToken()
  await getPool().query(
    `update auth.users set invite_token_hash = $2, invite_expires_at = now() + make_interval(days => $3)
      where id = $1 and password_hash is null`,
    [userId, hashToken(token), INVITE_DAYS],
  )
  return token
}

/** An invited teammate of this organization who has not set a password yet. */
export async function findPendingInvite(email: string, organizationId: string): Promise<string | null> {
  const { rows } = await getPool().query(
    `select u.id from auth.users u join public.profiles p on p.id = u.id
      where u.email = $1 and u.password_hash is null and p.organization_id = $2`,
    [normaliseEmail(email), organizationId],
  )
  return rows[0]?.id ?? null
}

export async function inviteEmail(token: string): Promise<string | null> {
  const { rows } = await getPool().query(
    'select email from auth.users where invite_token_hash = $1 and invite_expires_at > now()',
    [hashToken(token)],
  )
  return rows[0]?.email ?? null
}

/** Sets the password and burns the token in one statement. */
export async function acceptInvite(token: string, password: string): Promise<string | null> {
  const hash = await hashPassword(password)
  const { rows } = await getPool().query(
    `update auth.users
        set password_hash = $2, invite_token_hash = null, invite_expires_at = null
      where invite_token_hash = $1 and invite_expires_at > now()
      returning id`,
    [hashToken(token), hash],
  )
  return rows[0]?.id ?? null
}
