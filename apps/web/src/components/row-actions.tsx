'use client'

import * as React from 'react'
import { MoreHorizontal, Pencil } from 'lucide-react'
import { Button } from '@khodal/ui/button'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from '@khodal/ui/dropdown-menu'
import { cn } from '@khodal/ui/utils'

export interface RowAction {
  label: string
  icon?: React.ComponentType<{ className?: string }>
  onSelect: () => void
  /** Renders in red and sits below a divider. */
  danger?: boolean
  disabled?: boolean
}

/**
 * The "⋯" menu at the end of a table row.
 *
 * Every list that can be edited gets one of these. Row-click-to-edit was
 * the original affordance and nobody could find it — a visible control is
 * the whole point.
 */
export function RowActions({
  actions, label = 'Row actions', className,
}: { actions: RowAction[]; label?: string; className?: string }) {
  const normal = actions.filter((a) => !a.danger)
  const danger = actions.filter((a) => a.danger)

  if (actions.length === 0) return null

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={label}
          className={cn('text-muted-foreground hover:text-foreground data-[state=open]:bg-accent', className)}
          onClick={(e) => e.stopPropagation()}
        >
          <MoreHorizontal className="size-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        {normal.map((a) => (
          <DropdownMenuItem
            key={a.label}
            disabled={a.disabled}
            onSelect={(e) => { e.preventDefault(); a.onSelect() }}
          >
            {a.icon && <a.icon className="size-3.5" />}
            {a.label}
          </DropdownMenuItem>
        ))}
        {danger.length > 0 && normal.length > 0 && <DropdownMenuSeparator />}
        {danger.map((a) => (
          <DropdownMenuItem
            key={a.label}
            disabled={a.disabled}
            onSelect={(e) => { e.preventDefault(); a.onSelect() }}
            className="text-destructive focus:text-destructive"
          >
            {a.icon && <a.icon className="size-3.5" />}
            {a.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** A always-visible Edit button, for places where a menu is overkill. */
export function EditButton({ onClick, label = 'Edit' }: { onClick: () => void; label?: string }) {
  return (
    <Button variant="outline" size="xs" onClick={(e) => { e.stopPropagation(); onClick() }}>
      <Pencil className="size-3" /> {label}
    </Button>
  )
}
