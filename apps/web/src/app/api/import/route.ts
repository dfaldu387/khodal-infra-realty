import { NextResponse, type NextRequest } from 'next/server'
import { createClient } from '@/lib/db/server'
import { requireSession, isBackOffice } from '@/lib/auth'
import {
  guessMapping, parseUpload, toDate, toEmail, toNumber, toPhone, type Row,
} from '@/lib/import/parse'
import { entityByKey } from '@/lib/import/schemas'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

const MAX_BYTES = 8 * 1024 * 1024

interface RowError { row: number; reason: string }

export async function POST(request: NextRequest) {
  const session = await requireSession()
  if (!isBackOffice(session.profile.role)) {
    return NextResponse.json({ error: 'Your role cannot import data.' }, { status: 403 })
  }

  const form = await request.formData()
  const file = form.get('file')
  const step = String(form.get('step') ?? 'preview')
  const entityKey = String(form.get('entity') ?? 'customers')

  if (!(file instanceof File)) {
    return NextResponse.json({ error: 'Attach a CSV or Excel file.' }, { status: 400 })
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json({ error: 'File is larger than 8 MB. Split it and try again.' }, { status: 413 })
  }

  const entity = entityByKey(entityKey)
  if (!entity) return NextResponse.json({ error: 'Unknown import target.' }, { status: 400 })

  let parsed
  try {
    parsed = await parseUpload(file)
  } catch (err) {
    return NextResponse.json(
      { error: `Could not read that file: ${err instanceof Error ? err.message : 'unknown format'}` },
      { status: 400 },
    )
  }

  if (parsed.columns.length === 0) {
    return NextResponse.json({ error: 'No header row found in that file.' }, { status: 400 })
  }

  if (step === 'preview') {
    return NextResponse.json({
      columns: parsed.columns,
      sample: parsed.rows.slice(0, 15),
      totalRows: parsed.rows.length,
      suggested: guessMapping(parsed.columns, entity.fields.map((f) => ({ key: f.key, aliases: f.aliases }))),
    })
  }

  // ---------------------------------------------------------- commit
  let mapping: Record<string, string>
  try {
    mapping = JSON.parse(String(form.get('mapping') ?? '{}'))
  } catch {
    return NextResponse.json({ error: 'Column mapping was malformed.' }, { status: 400 })
  }

  for (const field of entity.fields.filter((f) => f.required)) {
    if (!mapping[field.key]) {
      return NextResponse.json({ error: `Map a column to "${field.label}" before importing.` }, { status: 400 })
    }
  }

  const get = (row: Row, key: string) => {
    const col = mapping[key]
    return col ? (row[col] ?? '').trim() : ''
  }

  const db = await createClient()
  const orgId = session.profile.organization_id
  const errors: RowError[] = []
  let inserted = 0

  if (entityKey === 'customers') {
    const records = []
    for (const [i, row] of parsed.rows.entries()) {
      const name = get(row, 'name')
      if (!name) { errors.push({ row: i + 2, reason: 'Name is blank' }); continue }
      records.push({
        organization_id: orgId,
        name,
        phone: toPhone(get(row, 'phone')),
        email: toEmail(get(row, 'email')),
        customer_type: normaliseCustomerType(get(row, 'customer_type')),
        company_name: get(row, 'company_name') || null,
        gstin: get(row, 'gstin') || null,
        address: get(row, 'address') || null,
        city: get(row, 'city') || null,
        state: get(row, 'state') || null,
        pincode: get(row, 'pincode') || null,
        notes: get(row, 'notes') || null,
      })
    }
    inserted = await insertChunked(db, 'customers', records, errors)
  }

  else if (entityKey === 'builders') {
    const records = []
    for (const [i, row] of parsed.rows.entries()) {
      const name = get(row, 'name')
      if (!name) { errors.push({ row: i + 2, reason: 'Name is blank' }); continue }
      records.push({
        organization_id: orgId,
        name,
        contact_person: get(row, 'contact_person') || null,
        phone: toPhone(get(row, 'phone')),
        email: toEmail(get(row, 'email')),
        city: get(row, 'city') || null,
        state: get(row, 'state') || null,
        rera_number: get(row, 'rera_number') || null,
        default_fee_value: toNumber(get(row, 'default_fee_value')) ?? 2,
        notes: get(row, 'notes') || null,
      })
    }
    inserted = await insertChunked(db, 'builders', records, errors)
  }

  else if (entityKey === 'properties') {
    const { data: builders } = await db.from('builders').select('id, name')
    const builderByName = new Map((builders ?? []).map((b) => [b.name.toLowerCase().trim(), b.id]))

    const records = []
    for (const [i, row] of parsed.rows.entries()) {
      const title = get(row, 'title')
      if (!title) { errors.push({ row: i + 2, reason: 'Title is blank' }); continue }

      const builderName = get(row, 'builder_name').toLowerCase().trim()
      records.push({
        organization_id: orgId,
        title,
        code: get(row, 'code') || null,
        builder_id: builderName ? (builderByName.get(builderName) ?? null) : null,
        property_type: normalisePropertyType(get(row, 'property_type')),
        listing_type: /rent|lease/i.test(get(row, 'listing_type')) ? 'rent' as const : 'sale' as const,
        status: normalisePropertyStatus(get(row, 'status')),
        locality: get(row, 'locality') || null,
        city: get(row, 'city') || null,
        state: get(row, 'state') || null,
        area_sqft: toNumber(get(row, 'area_sqft')),
        price: toNumber(get(row, 'price')),
        monthly_rent: toNumber(get(row, 'monthly_rent')),
        description: get(row, 'description') || null,
      })
    }
    inserted = await insertChunked(db, 'properties', records, errors)
  }

  else if (entityKey === 'deals') {
    const [{ data: customers }, { data: properties }] = await Promise.all([
      db.from('customers').select('id, name, phone, email'),
      db.from('properties').select('id, title'),
    ])

    const byPhone = new Map<string, string>()
    const byName = new Map<string, string>()
    for (const c of customers ?? []) {
      if (c.phone) byPhone.set(c.phone.replace(/\D/g, '').slice(-10), c.id)
      byName.set(c.name.toLowerCase().trim(), c.id)
    }
    const propByTitle = new Map((properties ?? []).map((p) => [p.title.toLowerCase().trim(), p.id]))

    const records = []
    for (const [i, row] of parsed.rows.entries()) {
      const name = get(row, 'customer_name')
      const phone = get(row, 'customer_phone').replace(/\D/g, '').slice(-10)
      const customerId = (phone && byPhone.get(phone)) || byName.get(name.toLowerCase().trim())

      if (!customerId) {
        errors.push({ row: i + 2, reason: `No customer matches "${name || phone || 'blank'}" — import customers first` })
        continue
      }

      const fee = toNumber(get(row, 'fee_amount'))
      if (fee === null || fee <= 0) {
        errors.push({ row: i + 2, reason: 'Agency fee is missing or not a number' })
        continue
      }

      const dealType = /rent|lease|tenant/i.test(get(row, 'deal_type')) ? 'rent' as const : 'sale' as const
      const propTitle = get(row, 'property_title').toLowerCase().trim()

      records.push({
        organization_id: orgId,
        customer_id: customerId,
        property_id: propTitle ? (propByTitle.get(propTitle) ?? null) : null,
        assigned_agent_id: session.userId,
        deal_type: dealType,
        deal_value: dealType === 'sale' ? toNumber(get(row, 'deal_value')) : null,
        agreed_rent: dealType === 'rent' ? toNumber(get(row, 'agreed_rent')) : null,
        fee_type: 'flat' as const,
        fee_value: fee,
        fee_amount: fee,
        payment_window_days: Math.min(
          Math.max(Math.round(toNumber(get(row, 'payment_window_days')) ?? session.organization.default_payment_window_days), 0),
          365,
        ),
        closed_on: toDate(get(row, 'closed_on')) ?? new Date().toISOString().slice(0, 10),
        notes: get(row, 'notes') || null,
        status: 'active' as const,
        created_by: session.userId,
      })
    }
    inserted = await insertChunked(db, 'deals', records, errors)
  }

  return NextResponse.json({
    ok: errors.length === 0,
    entity: entityKey,
    totalRows: parsed.rows.length,
    inserted,
    skipped: parsed.rows.length - inserted,
    errors: errors.slice(0, 50),
    errorCount: errors.length,
  })
}

/* ------------------------------------------------------------ helpers */

async function insertChunked(
  db: Awaited<ReturnType<typeof createClient>>,
  table: 'customers' | 'builders' | 'properties' | 'deals',
  records: Record<string, unknown>[],
  errors: RowError[],
): Promise<number> {
  let inserted = 0
  const SIZE = 200

  for (let i = 0; i < records.length; i += SIZE) {
    const chunk = records.slice(i, i + SIZE)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error, count } = await (db.from(table) as any)
      .insert(chunk, { count: 'exact' })

    if (error) {
      // Fall back to row-by-row so one bad row does not sink the batch.
      for (const [j, record] of chunk.entries()) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const { error: rowError } = await (db.from(table) as any).insert(record)
        if (rowError) errors.push({ row: i + j + 2, reason: rowError.message })
        else inserted++
      }
    } else {
      inserted += count ?? chunk.length
    }
  }
  return inserted
}

function normaliseCustomerType(v: string) {
  const s = v.toLowerCase()
  if (/tenant|rent/.test(s)) return 'tenant' as const
  if (/landlord|owner/.test(s)) return 'landlord' as const
  if (/sell/.test(s)) return 'seller' as const
  if (/buy|purchase/.test(s)) return 'buyer' as const
  return 'buyer' as const
}

function normalisePropertyType(v: string) {
  const s = v.toLowerCase()
  if (/industr|shed|factory/.test(s)) return 'industrial' as const
  if (/warehouse|godown/.test(s)) return 'warehouse' as const
  if (/shop|retail/.test(s)) return 'shop' as const
  if (/office/.test(s)) return 'office' as const
  if (/land|plot/.test(s)) return 'land' as const
  if (/commercial/.test(s)) return 'commercial' as const
  if (/resi|flat|apartment|bungalow|villa|house/.test(s)) return 'residential' as const
  return 'other' as const
}

function normalisePropertyStatus(v: string) {
  const s = v.toLowerCase()
  if (/sold/.test(s)) return 'sold' as const
  if (/rented|let|occupied/.test(s)) return 'rented' as const
  if (/negoti|talk|progress|hold/.test(s)) return 'under_negotiation' as const
  if (/withdraw|closed|cancel/.test(s)) return 'withdrawn' as const
  return 'available' as const
}
