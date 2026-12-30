'use client'

import { Check, Monitor, Moon, Palette, Sun } from 'lucide-react'
import { Button } from '@khodal/ui/button'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuLabel,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from '@khodal/ui/dropdown-menu'
import { Tooltip, TooltipContent, TooltipTrigger } from '@khodal/ui/tooltip'
import { ACCENTS, useTheme, type Mode } from '@/components/theme-provider'
import { cn } from '@khodal/ui/utils'

const MODES: { id: Mode; label: string; icon: typeof Sun }[] = [
  { id: 'light', label: 'Light', icon: Sun },
  { id: 'dark', label: 'Dark', icon: Moon },
  { id: 'system', label: 'System', icon: Monitor },
]

export function ThemeMenu() {
  const { mode, accent, resolved, setMode, setAccent } = useTheme()

  return (
    <DropdownMenu>
      <Tooltip>
        <TooltipTrigger asChild>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Appearance"
              className="hover:bg-accent relative rounded-full transition-colors"
            >
              {resolved === 'dark'
                ? <Moon className="size-[17px]" />
                : <Sun className="size-[17px]" />}
            </Button>
          </DropdownMenuTrigger>
        </TooltipTrigger>
        <TooltipContent>Appearance</TooltipContent>
      </Tooltip>

      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuLabel className="text-muted-foreground text-[11px] font-semibold tracking-wide uppercase">
          Mode
        </DropdownMenuLabel>

        {/* Segmented control reads faster than three checkable rows. */}
        <div className="bg-muted mx-2 mb-1 grid grid-cols-3 gap-1 rounded-lg p-1">
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setMode(m.id)}
              aria-pressed={mode === m.id}
              className={cn(
                'flex h-8 items-center justify-center gap-1.5 rounded-md text-[12px] font-medium transition-all',
                mode === m.id
                  ? 'bg-card text-foreground shadow-sm ring-1 ring-border'
                  : 'text-muted-foreground hover:text-foreground hover:bg-accent/60',
              )}
            >
              <m.icon className="size-3.5" />
              {m.label}
            </button>
          ))}
        </div>

        <DropdownMenuSeparator />

        <DropdownMenuLabel className="text-muted-foreground flex items-center gap-1.5 text-[11px] font-semibold tracking-wide uppercase">
          <Palette className="size-3" /> Accent
        </DropdownMenuLabel>

        <div className="grid grid-cols-6 gap-1.5 px-2 pt-1 pb-2">
          {ACCENTS.map((a) => (
            <Tooltip key={a.id}>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={() => setAccent(a.id)}
                  aria-label={a.label}
                  aria-pressed={accent === a.id}
                  className={cn(
                    'flex size-7 items-center justify-center rounded-full ring-offset-2 transition-transform',
                    'ring-offset-popover hover:scale-110',
                    accent === a.id ? 'ring-foreground/60 ring-2' : 'ring-transparent',
                  )}
                  style={{ backgroundColor: a.swatch }}
                >
                  {accent === a.id && <Check className="size-3.5 text-white" strokeWidth={3} />}
                </button>
              </TooltipTrigger>
              <TooltipContent>{a.label}</TooltipContent>
            </Tooltip>
          ))}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
