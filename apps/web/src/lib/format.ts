import { differenceInCalendarDays, format, parseISO } from 'date-fns'

const inr = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
})

const inrPrecise = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

export function formatCurrency(value: number | null | undefined, precise = false) {
  const n = Number(value ?? 0)
  return precise ? inrPrecise.format(n) : inr.format(n)
}

/**
 * PDFKit's built-in fonts are WinAnsi and have no U+20B9. We only emit the
 * rupee glyph once a Unicode TTF has been registered (see lib/pdf/invoice.ts).
 */
export function formatCurrencyAscii(value: number | null | undefined) {
  const n = Number(value ?? 0)
  return `Rs. ${new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n)}`
}

/** 1250000 -> "12.5L", 25000000 -> "2.5Cr" — for dense KPI tiles. */
export function formatCompactINR(value: number | null | undefined) {
  const n = Number(value ?? 0)
  const abs = Math.abs(n)
  if (abs >= 1_00_00_000) return `₹${(n / 1_00_00_000).toFixed(2)}Cr`
  if (abs >= 1_00_000) return `₹${(n / 1_00_000).toFixed(2)}L`
  if (abs >= 1_000) return `₹${(n / 1_000).toFixed(1)}K`
  return `₹${n.toFixed(0)}`
}

export function formatNumber(value: number | null | undefined) {
  return new Intl.NumberFormat('en-IN').format(Number(value ?? 0))
}

export function formatDate(value: string | Date | null | undefined, pattern = 'd MMM yyyy') {
  if (!value) return '—'
  const d = typeof value === 'string' ? parseISO(value) : value
  if (Number.isNaN(d.getTime())) return '—'
  return format(d, pattern)
}

export function formatDateTime(value: string | Date | null | undefined) {
  return formatDate(value, "d MMM yyyy, h:mm a")
}

/** Negative = overdue by n days. */
export function daysUntil(value: string | Date | null | undefined): number | null {
  if (!value) return null
  const d = typeof value === 'string' ? parseISO(value) : value
  if (Number.isNaN(d.getTime())) return null
  return differenceInCalendarDays(d, new Date())
}

export function dueLabel(dueDate: string | null | undefined) {
  const n = daysUntil(dueDate)
  if (n === null) return '—'
  if (n === 0) return 'Due today'
  if (n === 1) return 'Due tomorrow'
  if (n > 0) return `in ${n} days`
  if (n === -1) return '1 day overdue'
  return `${Math.abs(n)} days overdue`
}

export function initials(name: string | null | undefined) {
  if (!name) return '??'
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('')
}

export function todayISO() {
  return format(new Date(), 'yyyy-MM-dd')
}
