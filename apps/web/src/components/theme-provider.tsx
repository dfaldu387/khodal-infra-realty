'use client'

import * as React from 'react'

export const ACCENTS = [
  { id: 'emerald', label: 'Khodal green', swatch: 'oklch(0.52 0.092 164)' },
  { id: 'azure', label: 'Azure', swatch: 'oklch(0.52 0.165 258)' },
  { id: 'violet', label: 'Violet', swatch: 'oklch(0.52 0.18 302)' },
  { id: 'amber', label: 'Amber', swatch: 'oklch(0.61 0.13 60)' },
  { id: 'rose', label: 'Rose', swatch: 'oklch(0.545 0.19 20)' },
  { id: 'slate', label: 'Graphite', swatch: 'oklch(0.495 0.028 246)' },
] as const

export type Accent = (typeof ACCENTS)[number]['id']
export type Mode = 'light' | 'dark' | 'system'

const MODE_KEY = 'feepulse.mode'
const ACCENT_KEY = 'feepulse.accent'

/**
 * Runs before first paint, so the page never flashes the wrong theme.
 * Kept as a string because it has to be inlined into <head> ahead of React.
 */
export const themeInitScript = `
(function () {
  try {
    var m = localStorage.getItem('${MODE_KEY}') || 'system';
    var a = localStorage.getItem('${ACCENT_KEY}') || 'emerald';
    var dark = m === 'dark' || (m === 'system' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches);
    var r = document.documentElement;
    r.setAttribute('data-theme', dark ? 'dark' : 'light');
    r.setAttribute('data-accent', a);
  } catch (e) {
    document.documentElement.setAttribute('data-theme', 'light');
    document.documentElement.setAttribute('data-accent', 'emerald');
  }
})();
`

interface ThemeContextValue {
  mode: Mode
  accent: Accent
  resolved: 'light' | 'dark'
  setMode: (mode: Mode) => void
  setAccent: (accent: Accent) => void
}

const ThemeContext = React.createContext<ThemeContextValue | null>(null)

export function useTheme() {
  const ctx = React.useContext(ThemeContext)
  if (!ctx) throw new Error('useTheme must be used inside <ThemeProvider>')
  return ctx
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [mode, setModeState] = React.useState<Mode>('system')
  const [accent, setAccentState] = React.useState<Accent>('emerald')
  const [resolved, setResolved] = React.useState<'light' | 'dark'>('light')

  // Adopt whatever the init script already put on <html>.
  React.useEffect(() => {
    const root = document.documentElement
    setModeState((localStorage.getItem(MODE_KEY) as Mode | null) ?? 'system')
    setAccentState((localStorage.getItem(ACCENT_KEY) as Accent | null) ?? 'emerald')
    setResolved(root.getAttribute('data-theme') === 'dark' ? 'dark' : 'light')
  }, [])

  const apply = React.useCallback((next: Mode) => {
    const dark = next === 'dark'
      || (next === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light')
    setResolved(dark ? 'dark' : 'light')
  }, [])

  // Follow the OS while the user is on "system".
  React.useEffect(() => {
    if (mode !== 'system') return
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = () => apply('system')
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [mode, apply])

  const setMode = React.useCallback((next: Mode) => {
    setModeState(next)
    localStorage.setItem(MODE_KEY, next)
    apply(next)
  }, [apply])

  const setAccent = React.useCallback((next: Accent) => {
    setAccentState(next)
    localStorage.setItem(ACCENT_KEY, next)
    document.documentElement.setAttribute('data-accent', next)
  }, [])

  const value = React.useMemo(
    () => ({ mode, accent, resolved, setMode, setAccent }),
    [mode, accent, resolved, setMode, setAccent],
  )

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}
