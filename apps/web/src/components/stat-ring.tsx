import { cn } from '@khodal/ui/utils'

/**
 * A plain SVG progress ring — no chart library, no client JS. Used for
 * the recovery rate, where the shape communicates "how much of the pie"
 * faster than the number alone.
 */
export function StatRing({
  value, label, sublabel, tone = 'brand', size = 132,
}: {
  /** 0–100 */
  value: number
  label: string
  sublabel?: string
  tone?: 'brand' | 'positive' | 'warning' | 'danger'
  size?: number
}) {
  const pct = Math.max(0, Math.min(100, value))
  const stroke = 10
  const r = (size - stroke) / 2
  const circumference = 2 * Math.PI * r
  const dash = (pct / 100) * circumference

  const strokeClass = {
    brand: 'stroke-brand-500',
    positive: 'stroke-success-text',
    warning: 'stroke-warning-text',
    danger: 'stroke-danger-text',
  }[tone]

  const textClass = {
    brand: 'text-brand-700 dark:text-brand-300',
    positive: 'text-success-text',
    warning: 'text-warning-text',
    danger: 'text-danger-text',
  }[tone]

  return (
    <div className="flex flex-col items-center">
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90" role="img" aria-label={`${label}: ${pct.toFixed(1)}%`}>
          <circle
            cx={size / 2} cy={size / 2} r={r}
            fill="none" strokeWidth={stroke} strokeLinecap="round"
            className="stroke-muted"
          />
          <circle
            cx={size / 2} cy={size / 2} r={r}
            fill="none" strokeWidth={stroke} strokeLinecap="round"
            strokeDasharray={`${dash} ${circumference - dash}`}
            className={strokeClass}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className={cn('money text-[26px] leading-none font-semibold', textClass)}>
            {pct.toFixed(1)}%
          </span>
          <span className="text-muted-foreground mt-1 text-[11px] font-medium">{label}</span>
        </div>
      </div>
      {sublabel && (
        <p className="text-muted-foreground mt-3 text-center text-[12px] leading-snug">{sublabel}</p>
      )}
    </div>
  )
}
