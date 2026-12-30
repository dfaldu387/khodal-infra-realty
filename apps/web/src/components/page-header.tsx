import type { ReactNode } from 'react'
import { cn } from '@khodal/ui/utils'

export function PageHeader({
  title, description, actions, eyebrow, className,
}: {
  title: string
  description?: string
  actions?: ReactNode
  /** Small label above the title, e.g. the section name. */
  eyebrow?: string
  className?: string
}) {
  return (
    <div
      className={cn(
        'bg-card/60 flex flex-wrap items-end justify-between gap-4 border-b px-6 py-5 backdrop-blur-xl',
        className,
      )}
    >
      <div className="min-w-0">
        {eyebrow && (
          <p className="text-brand-700 dark:text-brand-300 mb-1 text-[11px] font-semibold tracking-[0.08em] uppercase">
            {eyebrow}
          </p>
        )}
        <h1 className="text-[20px] leading-tight font-semibold tracking-[-0.02em]">{title}</h1>
        {description && (
          <p className="text-muted-foreground mt-1 text-[13px] leading-snug">{description}</p>
        )}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </div>
  )
}
