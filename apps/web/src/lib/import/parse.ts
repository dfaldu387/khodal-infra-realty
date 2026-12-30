import 'server-only'
import Papa from 'papaparse'
import ExcelJS from 'exceljs'

export type Row = Record<string, string>

export interface ParsedFile {
  columns: string[]
  rows: Row[]
}

const MAX_ROWS = 5000

/** Accepts .csv, .tsv, .xlsx and .xls-as-xlsx; returns strings throughout. */
export async function parseUpload(file: File): Promise<ParsedFile> {
  const name = file.name.toLowerCase()

  if (name.endsWith('.xlsx') || name.endsWith('.xlsm') || name.endsWith('.xls')) {
    return parseWorkbook(await file.arrayBuffer())
  }
  return parseDelimited(await file.text(), name.endsWith('.tsv') ? '\t' : undefined)
}

function parseDelimited(text: string, delimiter?: string): ParsedFile {
  const result = Papa.parse<Row>(text, {
    header: true,
    skipEmptyLines: 'greedy',
    delimiter,
    transformHeader: (h) => h.trim(),
  })

  const columns = (result.meta.fields ?? []).filter(Boolean)
  const rows = (result.data ?? [])
    .slice(0, MAX_ROWS)
    .map((r) => normaliseRow(r, columns))
    .filter((r) => Object.values(r).some((v) => v !== ''))

  return { columns, rows }
}

async function parseWorkbook(data: ArrayBuffer): Promise<ParsedFile> {
  const wb = new ExcelJS.Workbook()
  // exceljs types still expect the pre-Node-22 Buffer shape.
  await wb.xlsx.load(Buffer.from(data) as unknown as Parameters<typeof wb.xlsx.load>[0])

  const ws = wb.worksheets[0]
  if (!ws) return { columns: [], rows: [] }

  const headerRow = ws.getRow(1)
  const columns: string[] = []
  headerRow.eachCell({ includeEmpty: false }, (cell, col) => {
    columns[col - 1] = String(cell.value ?? '').trim()
  })

  const rows: Row[] = []
  ws.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    if (rowNumber === 1 || rows.length >= MAX_ROWS) return

    const record: Row = {}
    columns.forEach((header, i) => {
      if (!header) return
      record[header] = cellToString(row.getCell(i + 1).value)
    })
    if (Object.values(record).some((v) => v !== '')) rows.push(record)
  })

  return { columns: columns.filter(Boolean), rows }
}

function cellToString(value: ExcelJS.CellValue): string {
  if (value === null || value === undefined) return ''
  if (value instanceof Date) return value.toISOString().slice(0, 10)
  if (typeof value === 'object') {
    if ('text' in value && typeof value.text === 'string') return value.text.trim()
    if ('result' in value) return String(value.result ?? '').trim()
    if ('richText' in value) {
      return (value.richText as { text: string }[]).map((t) => t.text).join('').trim()
    }
    if ('hyperlink' in value) return String(value.text ?? value.hyperlink ?? '').trim()
  }
  return String(value).trim()
}

function normaliseRow(row: Row, columns: string[]): Row {
  const out: Row = {}
  for (const col of columns) out[col] = String(row[col] ?? '').trim()
  return out
}

/* ----------------------------------------------------- value coercion */

/** Handles "₹25,000/-", "25000.00", "Rs 1.2 L" and plain numbers. */
export function toNumber(value: string | undefined): number | null {
  if (!value) return null
  const cleaned = value
    .replace(/[₹$,\s]/g, '')
    .replace(/\/-$/, '')
    .replace(/rs\.?/i, '')
    .trim()

  const lakh = /^([\d.]+)\s*l(ac|akh)?s?$/i.exec(cleaned)
  if (lakh) return Number(lakh[1]) * 100_000

  const crore = /^([\d.]+)\s*cr(ore)?s?$/i.exec(cleaned)
  if (crore) return Number(crore[1]) * 10_000_000

  const n = Number(cleaned)
  return Number.isFinite(n) ? n : null
}

/** Accepts ISO, dd/mm/yyyy, dd-mm-yyyy and "8 May 2026". */
export function toDate(value: string | undefined): string | null {
  if (!value) return null
  const v = value.trim()

  if (/^\d{4}-\d{2}-\d{2}/.test(v)) return v.slice(0, 10)

  const dmy = /^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/.exec(v)
  if (dmy) {
    const [, d, m, y] = dmy
    const year = y.length === 2 ? `20${y}` : y
    return `${year}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`
  }

  const parsed = new Date(v)
  if (!Number.isNaN(parsed.getTime())) return parsed.toISOString().slice(0, 10)
  return null
}

export function toEmail(value: string | undefined): string | null {
  const v = value?.trim().toLowerCase()
  if (!v) return null
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? v : null
}

export function toPhone(value: string | undefined): string | null {
  const v = value?.replace(/[^\d+]/g, '') ?? ''
  return v.length >= 7 ? v : null
}

/** Best-effort guess so the mapping screen opens pre-filled. */
export function guessMapping(columns: string[], targets: { key: string; aliases: string[] }[]) {
  const mapping: Record<string, string> = {}
  const used = new Set<string>()

  for (const target of targets) {
    const match = columns.find((col) => {
      if (used.has(col)) return false
      const c = col.toLowerCase().replace(/[^a-z0-9]/g, '')
      return target.aliases.some((a) => c === a || c.includes(a))
    })
    if (match) {
      mapping[target.key] = match
      used.add(match)
    }
  }
  return mapping
}
