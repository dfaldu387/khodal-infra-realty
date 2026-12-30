export interface SelectOption {
  value: string
  label: string
}

export type FilterDef =
  | { id: string; type: 'select'; label: string; options: SelectOption[]; placeholder?: string }
  | { id: string; type: 'date-range'; label: string }
  | { id: string; type: 'number-range'; label: string; prefix?: string; step?: number }

/** Flat, serialisable filter state — everything round-trips through the URL. */
export interface FilterValues {
  [id: string]: string | undefined
}

/** One removable chip in the "active filters" row. */
export interface ActivePill {
  id: string
  label: string
  value: string
  onRemove: () => void
}

export const RANGE_SEP = '..'

/** "1000..5000" -> [1000, 5000]; either side may be absent. */
export function parseRange(raw: string | undefined): [string, string] {
  if (!raw) return ['', '']
  const [a = '', b = ''] = raw.split(RANGE_SEP)
  return [a, b]
}

export function buildRange(a: string, b: string): string | undefined {
  if (!a && !b) return undefined
  return `${a}${RANGE_SEP}${b}`
}

/** Inclusive on both ends; an empty bound means "unbounded that way". */
export function withinNumberRange(value: number, raw: string | undefined): boolean {
  const [minRaw, maxRaw] = parseRange(raw)
  if (minRaw !== '' && value < Number(minRaw)) return false
  if (maxRaw !== '' && value > Number(maxRaw)) return false
  return true
}

/** Dates are ISO yyyy-mm-dd, so string comparison is correct and cheap. */
export function withinDateRange(iso: string | null, raw: string | undefined): boolean {
  if (!raw) return true
  if (!iso) return false
  const [from, to] = parseRange(raw)
  if (from && iso < from) return false
  if (to && iso > to) return false
  return true
}
