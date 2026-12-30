import { cn } from '@khodal/ui/utils'
import { formatCurrency } from '@/lib/format'

export function Money({
  value, precise = false, className, muted = false,
}: { value: number | null | undefined; precise?: boolean; className?: string; muted?: boolean }) {
  return (
    <span className={cn('tabular', muted && 'text-muted-foreground', className)}>
      {formatCurrency(value, precise)}
    </span>
  )
}
