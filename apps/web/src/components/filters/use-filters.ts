'use client'

import * as React from 'react'
import { usePathname, useSearchParams } from 'next/navigation'
import type { FilterValues } from './types'

/**
 * Filter state kept in the URL.
 *
 * Doing it this way means a filtered view is a link: the accounts person
 * can send "everything overdue above ₹50,000" to the owner and he opens
 * exactly that. Back/forward work too.
 *
 * history.replaceState is used rather than router.push so typing in the
 * search box does not spam the history stack or re-run server components.
 */
export function useFilters(keys: string[], defaults: FilterValues = {}) {
  const searchParams = useSearchParams()
  const pathname = usePathname()

  const readFromUrl = React.useCallback((): FilterValues => {
    const next: FilterValues = { ...defaults }
    for (const k of keys) {
      const v = searchParams.get(k)
      if (v !== null && v !== '') next[k] = v
      else if (!(k in defaults)) delete next[k]
    }
    return next
    // defaults is a literal at the call sites; keys is stable per screen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, ...keys])

  const [values, setValues] = React.useState<FilterValues>(readFromUrl)

  // Keep state in step when the user navigates back/forward.
  React.useEffect(() => {
    setValues(readFromUrl())
  }, [readFromUrl])

  const writeToUrl = React.useCallback((next: FilterValues) => {
    const params = new URLSearchParams(window.location.search)
    for (const k of keys) {
      const v = next[k]
      if (v === undefined || v === '' || v === defaults[k]) params.delete(k)
      else params.set(k, v)
    }
    const qs = params.toString()
    window.history.replaceState(null, '', qs ? `${pathname}?${qs}` : pathname)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, ...keys])

  const set = React.useCallback((id: string, value: string | undefined) => {
    setValues((prev) => {
      const next = { ...prev }
      if (value === undefined || value === '') delete next[id]
      else next[id] = value
      writeToUrl(next)
      return next
    })
  }, [writeToUrl])

  const reset = React.useCallback(() => {
    setValues(() => {
      const next = { ...defaults }
      writeToUrl(next)
      return next
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [writeToUrl])

  /** How many filters the user has actually applied, ignoring defaults. */
  const activeCount = React.useMemo(
    () => keys.filter((k) => {
      const v = values[k]
      return v !== undefined && v !== '' && v !== defaults[k]
    }).length,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [values, ...keys],
  )

  return { values, set, reset, activeCount }
}

/** Multi-select packed into one query param: "overdue,due_soon". */
export function useMultiValue(raw: string | undefined) {
  return React.useMemo(
    () => (raw ? raw.split(',').filter(Boolean) : []),
    [raw],
  )
}

export function toggleInList(list: string[], value: string): string | undefined {
  const next = list.includes(value)
    ? list.filter((v) => v !== value)
    : [...list, value]
  return next.length ? next.join(',') : undefined
}
