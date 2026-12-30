/**
 * Integration tests against the database in DATABASE_URL. They create two
 * throwaway agencies and delete them afterwards.
 */
import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import '../scripts/env'
import {
  acceptInvite, checkLogin, createSession, createUser, deleteSession, EmailTakenError,
  findSessionUser, issueInvite, setPassword,
} from '../src/accounts'
import { getPool, withActor } from '../src/pool'
import { DbClient } from '../src/query'

const stamp = Date.now()
const mail = (name: string) => `${name}.${stamp}@test.example.com`
const as = (id: string | null) => new DbClient({ kind: 'user', id })
const orgIds: string[] = []

let admin: string, agent: string, outsider: string, org: string, customer: string

async function orgOf(id: string) {
  const { rows } = await getPool().query('select organization_id from profiles where id = $1', [id])
  return rows[0].organization_id as string
}

async function newDeal(client: DbClient, agentId: string, fee = 1000) {
  const { data, error } = await client.from('deals').insert({
    organization_id: org, customer_id: customer, assigned_agent_id: agentId, created_by: agentId,
    deal_type: 'rent', agreed_rent: 5000, fee_type: 'flat', fee_value: fee, fee_amount: fee,
    payment_window_days: 7, closed_on: new Date().toISOString().slice(0, 10),
  }).select('*').single()
  assert.ifError(error)
  return data!
}

async function newInvoice(fee = 1000) {
  const deal = await newDeal(as(admin), admin, fee)
  const { data, error } = await as(admin).rpc('create_invoice_for_deal', { p_deal_id: deal.id })
  assert.ifError(error)
  return data!
}

before(async () => {
  admin = await createUser({ email: mail('admin'), password: 'correct horse', meta: { full_name: 'Admin', organization_name: `Test A ${stamp}` } })
  outsider = await createUser({ email: mail('outsider'), password: 'correct horse', meta: { full_name: 'Out', organization_name: `Test B ${stamp}` } })
  org = await orgOf(admin)
  orgIds.push(org, await orgOf(outsider))
  agent = await createUser({ email: mail('agent'), password: 'correct horse', meta: { full_name: 'Agent', role: 'agent', organization_id: org } })
  const { data, error } = await as(admin).from('customers')
    .insert({ organization_id: org, name: `O'Brien, "Quoted"; drop table deals` }).select('id').single()
  assert.ifError(error)
  customer = data!.id
})

after(async () => {
  const pool = getPool()
  await pool.query('delete from invoices where organization_id = any($1)', [orgIds])
  await pool.query('delete from deals where organization_id = any($1)', [orgIds])
  await pool.query('delete from auth.users where email like $1', [`%.${stamp}@test.example.com`])
  await pool.query('delete from organizations where id = any($1)', [orgIds])
  await pool.end()
})

test('sign-up creates an agency with an admin and reminder rules', async () => {
  const { data } = await as(admin).from('profiles').select('role').eq('id', admin).single()
  assert.equal(data!.role, 'admin')
  const { data: rules } = await as(admin).from('reminder_schedules').select('*')
  assert.equal(rules!.length, 4)
})

test('other agencies and signed-out callers see and change nothing', async () => {
  for (const who of [outsider, null]) {
    assert.equal((await as(who).from('customers').select('*')).data!.length, 0)
    const upd = await as(who).from('customers').update({ name: 'hacked' }).eq('id', customer)
    assert.equal(upd.count, 0)
    const ins = await as(who).from('customers').insert({ organization_id: org, name: 'x' })
    assert.equal(ins.error?.code, '42501')
  }
})

test('the request role cannot read accounts, and the role does not leak between queries', async () => {
  await assert.rejects(
    withActor({ kind: 'user', id: admin }, (c) => c.query('select * from auth.users')), /permission denied/)
  await assert.rejects(
    withActor({ kind: 'user', id: admin }, (c) => c.query('select * from auth.sessions')), /permission denied/)
  for (let i = 0; i < 12; i++) {
    const { rows } = await getPool().query(`select current_user as u, current_setting('app.user_id', true) as id`)
    assert.equal(rows[0].u, 'khodal_app')
    assert.equal(rows[0].id || null, null)
  }
})

test('agents see only their own deals and cannot record payments', async () => {
  const mine = await newDeal(as(agent), agent)
  const theirs = await newInvoice()
  const { data } = await as(agent).from('deals').select('id')
  assert.deepEqual(data!.map((d) => d.id), [mine.id])
  const pay = await as(agent).rpc('record_payment', { p_invoice_id: theirs.id, p_amount: 1 })
  assert.equal(pay.error?.code, '42501')
  const direct = await as(admin).from('payments').insert({ organization_id: org, invoice_id: theirs.id, amount: 1 })
  assert.equal(direct.error?.code, '42501')
})

test('embedded relations, counts and JSON types', async () => {
  const inv = await newInvoice(1234.5)
  await as(admin).rpc('record_payment', { p_invoice_id: inv.id, p_amount: 234.5 })
  const { data, error } = await as(admin).from('invoices').select(`
    *, customer:customers (id, name), deal:deals (id, deal_number, property:properties (id, title)), payments (*)
  `).eq('id', inv.id).single()
  assert.ifError(error)
  assert.equal(data!.total_amount, 1234.5)
  assert.equal(data!.balance_due, 1000)
  assert.match(data!.due_date, /^\d{4}-\d{2}-\d{2}$/)
  assert.equal((data!.customer as { id: string }).id, customer)
  assert.equal((data!.deal as { property: unknown }).property, null)
  assert.equal((data!.payments as unknown[]).length, 1)

  await as(admin).from('builders').insert({ organization_id: org, name: 'B' })
  const { data: b } = await as(admin).from('builders').select('*, properties(count)').single()
  assert.deepEqual(b!.properties, [{ count: 0 }])
  const head = await as(admin).from('profiles').select('id', { count: 'exact', head: true })
  assert.equal(head.count, 2)
})

test('every relation the pages embed resolves', async () => {
  const deal = await newDeal(as(agent), agent)
  const { data, error } = await as(admin).from('deals').select(`*,
    customer:customers (id), property:properties (id), builder:builders (id, name),
    agent:profiles (id, full_name), invoices (id, status)`).eq('id', deal.id).single()
  assert.ifError(error)
  assert.equal((data!.agent as { full_name: string }).full_name, 'Agent')
  assert.deepEqual(data!.invoices, [])
  assert.ifError((await as(admin).from('properties').select('*, builder:builders (id, name)')).error)
  assert.ifError((await as(admin).from('payments').select('*, invoice:invoices (invoice_number)')).error)
  assert.ifError((await as(admin).from('reminder_logs').select('*, invoice:invoices (id, status)')).error)
})

test('search treats input as data', async () => {
  const find = (q: string) => as(admin).from('customers').select('id').anyIlike(['name', 'phone'], `%${q}%`)
  assert.equal((await find(`O'Brien, "Quoted"`)).data!.length, 1)
  assert.equal((await find(`' or 1=1 --`)).data!.length, 0)
})

test('overpayment is refused and full payment settles the invoice and deal', async () => {
  const inv = await newInvoice()
  const over = await as(admin).rpc('record_payment', { p_invoice_id: inv.id, p_amount: 1001 })
  assert.match(over.error!.message, /exceeds the outstanding balance/)
  const paid = await as(admin).rpc('record_payment', { p_invoice_id: inv.id, p_amount: 1000 })
  assert.equal(paid.data!.status, 'paid')
  assert.equal(paid.data!.balance_due, 0)
  const { data: deal } = await as(admin).from('deals').select('status').eq('id', inv.deal_id).single()
  assert.equal(deal!.status, 'completed')
})

test('ten concurrent full payments: exactly one wins', async () => {
  const inv = await newInvoice()
  const results = await Promise.all(Array.from({ length: 10 }, () =>
    as(admin).rpc('record_payment', { p_invoice_id: inv.id, p_amount: 1000 })))
  assert.equal(results.filter((r) => !r.error).length, 1)
  const { data } = await as(admin).from('payments').select('id').eq('invoice_id', inv.id)
  assert.equal(data!.length, 1)
})

test('sign-in, sessions and lockout', async () => {
  assert.equal((await checkLogin(mail('ADMIN').toUpperCase(), 'correct horse')).ok, true)
  assert.deepEqual(await checkLogin(mail('nobody'), 'x'), { ok: false, reason: 'invalid' })

  const token = await createSession(admin)
  assert.equal((await findSessionUser(token))!.id, admin)
  await deleteSession(token)
  assert.equal(await findSessionUser(token), null)

  for (let i = 0; i < 10; i++) assert.equal((await checkLogin(mail('outsider'), 'wrong')).ok, false)
  assert.deepEqual(await checkLogin(mail('outsider'), 'correct horse'), { ok: false, reason: 'locked' })
})

test('changing a password retires the old one and every session', async () => {
  const [one, two, other] = await Promise.all([createSession(agent), createSession(agent), createSession(admin)])
  await setPassword(agent, 'brand new password')
  assert.equal(await findSessionUser(one), null)
  assert.equal(await findSessionUser(two), null)
  assert.equal((await findSessionUser(other))!.id, admin)
  assert.equal((await checkLogin(mail('agent'), 'correct horse')).ok, false)
  assert.equal((await checkLogin(mail('agent'), 'brand new password')).ok, true)
})

test('duplicate emails are refused; invites work once', async () => {
  await assert.rejects(createUser({ email: mail('admin'), password: 'whatever', meta: { full_name: 'X' } }), EmailTakenError)

  const invited = await createUser({ email: mail('invited'), password: null, meta: { full_name: 'I', role: 'accounts', organization_id: org } })
  assert.equal((await checkLogin(mail('invited'), '')).ok, false)
  const stale = await issueInvite(invited)
  const token = await issueInvite(invited)
  assert.equal(await acceptInvite(stale, 'new password'), null)
  assert.equal(await acceptInvite(token, 'new password'), invited)
  assert.equal(await acceptInvite(token, 'second try'), null)
  assert.equal((await checkLogin(mail('invited'), 'new password')).ok, true)
})
