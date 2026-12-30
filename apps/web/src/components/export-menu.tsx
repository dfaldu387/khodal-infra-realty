'use client'

import { Download, FileSpreadsheet } from 'lucide-react'
import { Button } from '@khodal/ui/button'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@khodal/ui/dropdown-menu'

const LABELS: Record<string, string> = {
  invoices: 'Invoice ledger',
  customers: 'Customer ledger',
  deals: 'Deals & dues',
}

export function ExportMenu({ entity }: { entity: 'invoices' | 'customers' | 'deals' }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm">
          <Download /> Export
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel>Download as .xlsx</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <a href={`/api/export/${entity}`} download>
            <FileSpreadsheet /> {LABELS[entity]} — all
          </a>
        </DropdownMenuItem>
        {entity === 'invoices' && (
          <>
            <DropdownMenuItem asChild>
              <a href="/api/export/invoices?status=overdue" download>
                <FileSpreadsheet /> Overdue only
              </a>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <a href="/api/export/invoices?status=pending,due_soon,overdue,partially_paid" download>
                <FileSpreadsheet /> Open dues only
              </a>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <a href="/api/export/invoices?status=paid" download>
                <FileSpreadsheet /> Settled only
              </a>
            </DropdownMenuItem>
          </>
        )}
        {entity === 'deals' && (
          <DropdownMenuItem asChild>
            <a href="/api/export/deals?status=active,invoiced" download>
              <FileSpreadsheet /> Open deals only
            </a>
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
