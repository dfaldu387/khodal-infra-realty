import { cn } from '@khodal/ui/utils'

type Tone = 'brand' | 'positive' | 'warning' | 'danger' | 'info'

/**
 * Each tone is a full set, so a card is coloured consistently: the icon
 * chip, the accent rule along the top, and the meter fill all come from
 * the same family. Tone carries meaning here — warning/danger are driven
 * by the actual numbers, never chosen for looks.
 */
const TONES: Record<Tone, { chip: string; rule: string; meter: string; value: string }> = {
  brand: {
    chip: 'bg-brand-400/15 text-brand-700 dark:text-brand-300 ring-brand-400/25',
    rule: 'from-brand-500 to-brand-300',
    meter: 'bg-brand-500',
    value: 'text-foreground',
  },
  positive: {
    chip: 'bg-success-soft text-success-text ring-success-line',
    rule: 'from-success-text to-success-line',
    meter: 'bg-success-text',
    value: 'text-foreground',
  },
  warning: {
    chip: 'bg-warning-soft text-warning-text ring-warning-line',
    rule: 'from-warning-text to-warning-line',
    meter: 'bg-warning-text',
    value: 'text-foreground',
  },
  danger: {
    chip: 'bg-danger-soft text-danger-text ring-danger-line',
    rule: 'from-danger-text to-danger-line',
    meter: 'bg-danger-text',
    value: 'text-foreground',
  },
  info: {
    chip: 'bg-info-soft text-info-text ring-info-line',
    rule: 'from-info-text to-info-line',
    meter: 'bg-info-text',
    value: 'text-foreground',
  },
}

export function KpiCard({
  label, value, sub, tone = 'brand', icon: Icon, meter,
}: {
  label: string
  value: string
  sub?: string
  tone?: Tone
  icon?: React.ComponentType<{ className?: string }>
  /** 0–100. Draws a thin progress meter under the figure. */
  meter?: number
}) {
  const t = TONES[tone]

  return (
    <div className="group glass relative overflow-hidden rounded-xl transition-colors hover:bg-accent">
      {/* A short tone bar, not a full-width stripe: enough to group the card
          with its state, quiet enough that five in a row still read as one set. */}
      <span className={cn('absolute top-0 left-4 h-[3px] w-9 rounded-b-full bg-gradient-to-r', t.rule)} />
      <div className="p-4">
        <div className="flex items-start justify-between gap-3">
          <p className="text-muted-foreground text-[12px] leading-tight font-medium">{label}</p>
          {Icon && (
            <span className={cn('flex size-8 shrink-0 items-center justify-center rounded-lg ring-1', t.chip)}>
              <Icon className="size-4" />
            </span>
          )}
        </div>

        <p className={cn('money mt-3 text-[28px] leading-none font-semibold', t.value)}>
          {value}
        </p>

        {typeof meter === 'number' && (
          <div className="bg-muted mt-3 h-1.5 w-full overflow-hidden rounded-full">
            <div
              className={cn('h-full rounded-full transition-[width] duration-700', t.meter)}
              style={{ width: `${Math.max(0, Math.min(100, meter))}%` }}
            />
          </div>
        )}

        {sub && <p className="text-muted-foreground mt-2 text-[12px] leading-snug">{sub}</p>}
      </div>
    </div>
  )
}
