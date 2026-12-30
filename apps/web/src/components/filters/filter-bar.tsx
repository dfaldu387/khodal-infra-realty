'use client'

import * as React from 'react'
import { Filter as FilterIcon, Search, X } from 'lucide-react'
import { Button } from '@khodal/ui/button'
import { Input } from '@khodal/ui/input'
import { Label } from '@khodal/ui/label'
import { Popover, PopoverContent, PopoverTrigger } from '@khodal/ui/popover'
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@khodal/ui/select'
import { Separator } from '@khodal/ui/separator'
import { cn } from '@khodal/ui/utils'
import {
  buildRange, parseRange, type ActivePill, type FilterDef, type FilterValues,
} from './types'

const ANY = '__any__'

export interface QuickChip {
  value: string
  label: string
  count?: number
  /** Optional dot colour, e.g. 'bg-danger-text'. */
  dot?: string
}

/**
 * The standard filter header for every list screen.
 *
 * Three tiers, so the common case stays one click and the rare case is
 * still reachable:
 *   1. search            — always visible
 *   2. quick chips       — the statuses people filter by every day
 *   3. "Filters" popover — dates, amounts, agent, city and so on
 * Whatever is applied is then restated as removable pills, because a
 * filter you cannot see is a filter you forget you set.
 */
export function FilterBar({
  search, onSearch, searchPlaceholder = 'Search…',
  chips, selectedChips, onToggleChip,
  defs, values, onChange, onReset,
  activeCount, pills, resultLabel, actions,
}: {
  search: string
  onSearch: (value: string) => void
  searchPlaceholder?: string
  chips?: QuickChip[]
  selectedChips?: string[]
  onToggleChip?: (value: string) => void
  defs?: FilterDef[]
  values: FilterValues
  onChange: (id: string, value: string | undefined) => void
  onReset: () => void
  activeCount: number
  pills: ActivePill[]
  /** e.g. "12 of 48 invoices" */
  resultLabel?: React.ReactNode
  actions?: React.ReactNode
}) {
  const [open, setOpen] = React.useState(false)

  return (
    <div className="mb-4 space-y-3">
      {/* ------------------------------------------------- row 1: search */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full max-w-xs">
          <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2" />
          <Input
            value={search}
            onChange={(e) => onSearch(e.target.value)}
            placeholder={searchPlaceholder}
            className="h-9 pr-8 pl-8 text-[13px]"
          />
          {search && (
            <button
              type="button"
              onClick={() => onSearch('')}
              aria-label="Clear search"
              className="text-muted-foreground hover:text-foreground absolute top-1/2 right-2 -translate-y-1/2 transition-colors"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>

        {defs && defs.length > 0 && (
          <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                className={cn('h-9 gap-1.5', activeCount > 0 && 'border-brand-500/60 text-brand-700 dark:text-brand-300')}
              >
                <FilterIcon className="size-3.5" />
                Filters
                {activeCount > 0 && (
                  <span className="bg-brand-600 ml-0.5 flex size-4 items-center justify-center rounded-full text-[10.5px] font-semibold text-white">
                    {activeCount}
                  </span>
                )}
              </Button>
            </PopoverTrigger>

            <PopoverContent align="start" className="w-80 p-0">
              <div className="flex items-center justify-between px-4 py-3">
                <p className="text-[13px] font-semibold">Filters</p>
                <Button variant="ghost" size="xs" onClick={onReset} disabled={activeCount === 0}>
                  Reset
                </Button>
              </div>
              <Separator />

              <div className="max-h-[22rem] space-y-4 overflow-y-auto px-4 py-4">
                {defs.map((def) => (
                  <FilterField
                    key={def.id}
                    def={def}
                    value={values[def.id]}
                    onChange={(v) => onChange(def.id, v)}
                  />
                ))}
              </div>

              <Separator />
              <div className="px-4 py-3">
                <Button size="sm" className="w-full" onClick={() => setOpen(false)}>
                  Show results
                </Button>
              </div>
            </PopoverContent>
          </Popover>
        )}

        <div className="text-muted-foreground ml-auto flex items-center gap-3 text-[12.5px]">
          {resultLabel}
          {actions}
        </div>
      </div>

      {/* --------------------------------------------- row 2: quick chips */}
      {chips && chips.length > 0 && onToggleChip && (
        <div className="flex flex-wrap items-center gap-1.5">
          {chips
            // A chip with nothing behind it is noise; keep it only while it
            // is the active filter, so the user can still switch it off.
            .filter((chip) => chip.count !== 0 || selectedChips?.includes(chip.value))
            .map((chip) => {
            const on = selectedChips?.includes(chip.value)
            return (
              <button
                key={chip.value}
                type="button"
                onClick={() => onToggleChip(chip.value)}
                aria-pressed={on}
                className={cn(
                  'inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-[12px] font-medium transition-all',
                  on
                    ? 'border-brand-500 bg-brand-600 text-white shadow-sm'
                    : 'bg-card text-muted-foreground hover:border-brand-400/50 hover:text-foreground hover:bg-accent',
                )}
              >
                {chip.dot && (
                  <span className={cn('size-1.5 rounded-full', on ? 'bg-white/80' : chip.dot)} aria-hidden />
                )}
                {chip.label}
                {typeof chip.count === 'number' && (
                  <span className={cn('tabular text-[11px]', on ? 'text-white/75' : 'text-muted-foreground/70')}>
                    {chip.count}
                  </span>
                )}
              </button>
            )
          })}
        </div>
      )}

      {/* ------------------------------------------- row 3: active pills */}
      {pills.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-muted-foreground text-[11.5px]">Active:</span>
          {pills.map((pill) => (
            <span
              key={pill.id}
              className="bg-accent text-foreground inline-flex h-6 items-center gap-1 rounded-full border px-2 text-[11.5px]"
            >
              <span className="text-muted-foreground">{pill.label}:</span>
              <span className="font-medium">{pill.value}</span>
              <button
                type="button"
                onClick={pill.onRemove}
                aria-label={`Remove ${pill.label} filter`}
                className="text-muted-foreground hover:text-foreground ml-0.5 transition-colors"
              >
                <X className="size-3" />
              </button>
            </span>
          ))}
          <Button variant="ghost" size="xs" onClick={onReset} className="h-6 text-[11.5px]">
            Clear all
          </Button>
        </div>
      )}
    </div>
  )
}

function FilterField({
  def, value, onChange,
}: { def: FilterDef; value: string | undefined; onChange: (v: string | undefined) => void }) {
  if (def.type === 'select') {
    return (
      <div className="space-y-1.5">
        <Label className="text-[12px]">{def.label}</Label>
        <Select
          value={value ?? ANY}
          onValueChange={(v) => onChange(v === ANY ? undefined : v)}
        >
          <SelectTrigger size="sm" className="w-full">
            <SelectValue placeholder={def.placeholder ?? 'Any'} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ANY}>{def.placeholder ?? 'Any'}</SelectItem>
            {def.options.map((o) => (
              <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    )
  }

  if (def.type === 'date-range') {
    const [from, to] = parseRange(value)
    return (
      <div className="space-y-1.5">
        <Label className="text-[12px]">{def.label}</Label>
        <div className="grid grid-cols-2 gap-2">
          <Input
            type="date" value={from} aria-label={`${def.label} from`}
            onChange={(e) => onChange(buildRange(e.target.value, to))}
            className="h-8 text-[12.5px]"
          />
          <Input
            type="date" value={to} aria-label={`${def.label} to`}
            onChange={(e) => onChange(buildRange(from, e.target.value))}
            className="h-8 text-[12.5px]"
          />
        </div>
      </div>
    )
  }

  const [min, max] = parseRange(value)
  return (
    <div className="space-y-1.5">
      <Label className="text-[12px]">{def.label}</Label>
      <div className="grid grid-cols-2 gap-2">
        <div className="relative">
          {def.prefix && (
            <span className="text-muted-foreground pointer-events-none absolute top-1/2 left-2 -translate-y-1/2 text-[12px]">
              {def.prefix}
            </span>
          )}
          <Input
            type="number" inputMode="numeric" min={0} step={def.step ?? 1}
            value={min} placeholder="Min" aria-label={`${def.label} minimum`}
            onChange={(e) => onChange(buildRange(e.target.value, max))}
            className={cn('h-8 text-[12.5px]', def.prefix && 'pl-6')}
          />
        </div>
        <div className="relative">
          {def.prefix && (
            <span className="text-muted-foreground pointer-events-none absolute top-1/2 left-2 -translate-y-1/2 text-[12px]">
              {def.prefix}
            </span>
          )}
          <Input
            type="number" inputMode="numeric" min={0} step={def.step ?? 1}
            value={max} placeholder="Max" aria-label={`${def.label} maximum`}
            onChange={(e) => onChange(buildRange(min, e.target.value))}
            className={cn('h-8 text-[12.5px]', def.prefix && 'pl-6')}
          />
        </div>
      </div>
    </div>
  )
}
