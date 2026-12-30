import { withActor, type Actor } from './pool'
import type { Database } from './types'

/**
 * A small query builder over `pg`. It covers what this app needs and no
 * more: filters, ordering, embedded relations, writes, and whitelisted
 * function calls. Errors come back as values, never thrown.
 *
 * Postgres builds the JSON, so numerics arrive as numbers and dates as
 * plain 'YYYY-MM-DD' strings.
 */

type Tables = Database['public']['Tables']
type Functions = Database['public']['Functions']
export type TableName = keyof Tables

export interface DbError { message: string; code?: string }

export type Result<T> =
  | { data: T; error: null; count: number | null }
  | { data: null; error: DbError; count: null }

/* --------------------------------------------------------- select types */

type Trim<S extends string> = S extends ` ${infer R}` | `\n${infer R}` ? Trim<R>
  : S extends `${infer L} ` | `${infer L}\n` ? Trim<L> : S
type Split<S extends string> = S extends `${infer A},${infer B}` ? Trim<A> | Split<B> : Trim<S>

type Embeds = {
  customer?: unknown; property?: unknown; builder?: unknown; agent?: unknown
  deal?: unknown; invoice?: unknown; invoices?: unknown; payments?: unknown; properties?: unknown
}

type Selected<Row, S extends string> =
  string extends S ? Row & Embeds
    : S extends `${string}(${string}` ? Row & Embeds
      : S extends '*' ? Row
        : Pick<Row, Split<S> & keyof Row>

/* ------------------------------------------------------------ relations */

/** parent -> child: the joining column, and which side holds it. */
const RELATIONS: Partial<Record<TableName, Partial<Record<TableName, { one: string } | { many: string }>>>> = {
  deals: {
    customers: { one: 'customer_id' },
    properties: { one: 'property_id' },
    builders: { one: 'builder_id' },
    profiles: { one: 'assigned_agent_id' },
    invoices: { many: 'deal_id' },
  },
  invoices: {
    customers: { one: 'customer_id' },
    deals: { one: 'deal_id' },
    payments: { many: 'invoice_id' },
  },
  properties: { builders: { one: 'builder_id' } },
  builders: { properties: { many: 'builder_id' } },
  payments: { invoices: { one: 'invoice_id' } },
  reminder_logs: { invoices: { one: 'invoice_id' } },
}

const FUNCTIONS: Record<keyof Functions, 'one' | 'many' | 'void'> = {
  org_dashboard_metrics: 'many',
  record_payment: 'one',
  void_payment: 'one',
  create_invoice_for_deal: 'one',
  refresh_invoice_statuses: 'one',
  recalc_invoice: 'one',
  next_invoice_number: 'one',
  seed_default_reminder_rules: 'void',
}

/* ------------------------------------------------------------------ sql */

function ident(name: string): string {
  if (!/^[a-z_][a-z0-9_]*$/.test(name)) throw new Error(`Invalid identifier "${name}"`)
  return `"${name}"`
}

/** Splits on commas that are not inside brackets. */
function splitTop(list: string): string[] {
  const parts: string[] = []
  let depth = 0
  let current = ''
  for (const ch of list) {
    if (ch === '(') depth++
    if (ch === ')') depth--
    if (ch === ',' && depth === 0) { parts.push(current); current = '' } else current += ch
  }
  parts.push(current)
  return parts.map((p) => p.trim()).filter(Boolean)
}

/**
 * Turns `*, customer:customers (id, name), payments (*)` into SQL columns.
 * Embeds are correlated subqueries, so row-level security applies to them.
 */
function columnsSql(table: TableName, list: string, alias = 't'): string {
  return splitTop(list).map((part) => {
    const embed = /^(?:([a-z_]+)\s*:\s*)?([a-z_]+)\s*\(([\s\S]*)\)$/.exec(part)
    if (!embed) return part === '*' ? `${alias}.*` : `${alias}.${ident(part)}`

    const child = embed[2] as TableName
    const name = ident(embed[1] ?? child)
    const inner = embed[3].trim()
    const rel = RELATIONS[table]?.[child]
    if (!rel) throw new Error(`No relation from ${table} to ${child}`)

    const next = `${alias}_${child}`
    if ('one' in rel) {
      return `(select row_to_json(j) from (select ${columnsSql(child, inner, next)} from ${ident(child)} ${next}
        where ${next}.id = ${alias}.${ident(rel.one)}) j) as ${name}`
    }

    const from = `from ${ident(child)} ${next} where ${next}.${ident(rel.many)} = ${alias}.id`
    if (inner === 'count') {
      return `(select json_build_array(json_build_object('count', count(*))) ${from}) as ${name}`
    }
    return `(select coalesce(json_agg(j), '[]') from (select ${columnsSql(child, inner, next)} ${from}) j) as ${name}`
  }).join(', ')
}

function toDbError(err: unknown): DbError {
  const e = err as { message?: string; code?: string }
  return { message: e?.message || e?.code || 'Database error', code: e?.code }
}

/* -------------------------------------------------------------- builder */

type Values = Record<string, unknown>
type Op = '=' | '>' | '>=' | '<='

class Query<Row, Data> implements PromiseLike<Result<Data>> {
  private action: 'select' | 'insert' | 'update' | 'delete' = 'select'
  private columns: string | null = null
  private values: Values[] = []
  private conflict: string[] | null = null
  private params: unknown[] = []
  private filters: string[] = []
  private orders: string[] = []
  private max: number | null = null
  private cardinality: 'many' | 'one' | 'maybe' = 'many'
  private headOnly = false

  constructor(private actor: Actor, private table: TableName) {}

  select<const S extends string = '*'>(columns?: S, options?: { count?: 'exact'; head?: boolean }) {
    this.columns = columns ?? '*'
    this.headOnly = options?.head ?? false
    return this as unknown as Query<Row, Selected<Row, S>[]>
  }

  insert(values: Partial<Row> | Partial<Row>[], _options?: { count?: 'exact' }) {
    this.action = 'insert'
    this.values = (Array.isArray(values) ? values : [values]) as Values[]
    return this as unknown as Query<Row, null>
  }

  upsert(values: Partial<Row> | Partial<Row>[], options: { onConflict: string }) {
    this.conflict = options.onConflict.split(',').map((c) => c.trim())
    return this.insert(values)
  }

  update(values: Partial<Row>) {
    this.action = 'update'
    this.values = [values as Values]
    return this as unknown as Query<Row, null>
  }

  delete() {
    this.action = 'delete'
    return this as unknown as Query<Row, null>
  }

  private bind(value: unknown): string {
    this.params.push(value)
    return `$${this.params.length}`
  }

  private where(column: string, op: Op, value: unknown) {
    this.filters.push(`t.${ident(column)} ${op} ${this.bind(value)}`)
    return this
  }

  eq(column: keyof Row & string, value: unknown) { return this.where(column, '=', value) }
  gt(column: keyof Row & string, value: unknown) { return this.where(column, '>', value) }
  gte(column: keyof Row & string, value: unknown) { return this.where(column, '>=', value) }
  lte(column: keyof Row & string, value: unknown) { return this.where(column, '<=', value) }

  in(column: keyof Row & string, values: readonly unknown[]) {
    this.filters.push(values.length
      ? `t.${ident(column)} in (${values.map((v) => this.bind(v)).join(', ')})`
      : 'false')
    return this
  }

  ilike(column: keyof Row & string, pattern: string) { return this.anyIlike([column], pattern) }

  /** Matches when any of the columns matches the pattern. */
  anyIlike(columns: (keyof Row & string)[], pattern: string) {
    const p = this.bind(pattern)
    this.filters.push(`(${columns.map((c) => `t.${ident(c)} ilike ${p}`).join(' or ')})`)
    return this
  }

  order(column: keyof Row & string, options?: { ascending?: boolean }) {
    this.orders.push(`t.${ident(column)} ${options?.ascending === false ? 'desc' : 'asc'}`)
    return this
  }

  limit(n: number) { this.max = Math.trunc(n); return this }

  /** Exactly one row, or an error. */
  single() {
    this.cardinality = 'one'
    return this as unknown as Query<Row, Data extends (infer R)[] ? R : Data>
  }

  /** One row or null. */
  maybeSingle() {
    this.cardinality = 'maybe'
    return this as unknown as Query<Row, Data extends (infer R)[] ? R | null : Data>
  }

  private whereSql() {
    return this.filters.length ? ` where ${this.filters.join(' and ')}` : ''
  }

  private writeSql(): string {
    const table = ident(this.table)

    if (this.action === 'delete') return `delete from ${table} t${this.whereSql()}`

    if (this.action === 'update') {
      const sets = Object.entries(this.values[0])
        .filter(([, v]) => v !== undefined)
        .map(([k, v]) => `${ident(k)} = ${this.bind(v)}`)
      if (!sets.length) throw new Error('Nothing to update')
      return `update ${table} t set ${sets.join(', ')}${this.whereSql()}`
    }

    const keys = [...new Set(this.values.flatMap((row) =>
      Object.keys(row).filter((k) => row[k] !== undefined)))]
    if (!keys.length) throw new Error('Nothing to insert')

    const rows = this.values.map((row) =>
      `(${keys.map((k) => (row[k] === undefined ? 'default' : this.bind(row[k]))).join(', ')})`)
    let sql = `insert into ${table} as t (${keys.map(ident).join(', ')}) values ${rows.join(', ')}`
    if (this.conflict) {
      sql += ` on conflict (${this.conflict.map(ident).join(', ')}) do update set ${
        keys.map((k) => `${ident(k)} = excluded.${ident(k)}`).join(', ')}`
    }
    return sql
  }

  private async run(): Promise<Result<Data>> {
    try {
      if (this.action === 'insert' && this.values.length === 0) {
        return { data: null as Data, error: null, count: 0 }
      }

      // A write nobody asked to read back.
      if (this.action !== 'select' && this.columns === null) {
        const sql = this.writeSql()
        const res = await withActor(this.actor, (c) => c.query(sql, this.params))
        return { data: null as Data, error: null, count: res.rowCount }
      }

      if (this.headOnly) {
        const sql = `select count(*)::int as n from ${ident(this.table)} t${this.whereSql()}`
        const res = await withActor(this.actor, (c) => c.query(sql, this.params))
        return { data: null as Data, error: null, count: res.rows[0].n }
      }

      const columns = columnsSql(this.table, this.columns ?? '*')
      const tail = (this.orders.length ? ` order by ${this.orders.join(', ')}` : '') +
        (this.max !== null ? ` limit ${this.max}` : '')
      const sql = this.action === 'select'
        ? `select row_to_json(q) as r from (select ${columns} from ${ident(this.table)} t${this.whereSql()}${tail}) q`
        : `with t as (${this.writeSql()} returning t.*) select row_to_json(q) as r from (select ${columns} from t) q`

      const res = await withActor(this.actor, (c) => c.query(sql, this.params))
      const rows = res.rows.map((x) => x.r)

      if (this.cardinality === 'many') return { data: rows as Data, error: null, count: rows.length }
      if (rows.length === 1) return { data: rows[0] as Data, error: null, count: 1 }
      if (rows.length === 0 && this.cardinality === 'maybe') return { data: null as Data, error: null, count: 0 }
      return {
        data: null, count: null,
        error: { message: rows.length ? 'More than one record matched.' : 'Record not found.' },
      }
    } catch (err) {
      return { data: null, error: toDbError(err), count: null }
    }
  }

  then<A = Result<Data>, B = never>(
    onfulfilled?: ((value: Result<Data>) => A | PromiseLike<A>) | null,
    onrejected?: ((reason: unknown) => B | PromiseLike<B>) | null,
  ): Promise<A | B> {
    return this.run().then(onfulfilled, onrejected)
  }
}

/* --------------------------------------------------------------- client */

export class DbClient {
  constructor(private actor: Actor) {}

  from<T extends TableName>(table: T) {
    return new Query<Tables[T]['Row'], null>(this.actor, table)
  }

  async rpc<F extends keyof Functions>(
    fn: F, args: Functions[F]['Args'],
  ): Promise<Result<Functions[F]['Returns']>> {
    type Returns = Functions[F]['Returns']
    try {
      const kind = FUNCTIONS[fn]
      if (!kind) throw new Error(`Unknown function "${String(fn)}"`)

      // Omitted arguments fall through to the defaults declared in SQL.
      const given = Object.entries(args).filter(([, v]) => v !== undefined)
      const call = `${ident(fn)}(${given.map(([k], i) => `${ident(k)} => $${i + 1}`).join(', ')})`
      const sql = kind === 'void' ? `select ${call}` : `select to_json(f) as r from ${call} f`

      const res = await withActor(this.actor, (c) => c.query(sql, given.map(([, v]) => v)))
      const data = kind === 'void' ? undefined
        : kind === 'many' ? res.rows.map((x) => x.r) : res.rows[0]?.r
      return { data: data as Returns, error: null, count: null }
    } catch (err) {
      return { data: null, error: toDbError(err), count: null }
    }
  }
}
