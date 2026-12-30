import type { ReactNode } from 'react'
import { cn } from '@khodal/ui/utils'

export function EmptyState({
  icon: Icon, title, description, action, className,
}: {
  icon?: React.ComponentType<{ className?: string }>
  title: string
  description?: string
  action?: ReactNode
  className?: string
}) {
  return (
    <div className={cn('flex flex-col items-center justify-center gap-2 px-6 py-16 text-center', className)}>
      {Icon && (
        <div className="mb-1 flex size-11 items-center justify-center rounded-full bg-white/[0.07] ring-1 ring-white/10">
          <Icon className="text-muted-foreground size-5" />
        </div>
      )}
      <p className="text-sm font-medium">{title}</p>
      {description && <p className="text-muted-foreground max-w-sm text-[13px]">{description}</p>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  )
}
