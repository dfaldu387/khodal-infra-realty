import {
  Building2, FileSpreadsheet, FileText, Handshake, LayoutDashboard,
  MapPinHouse, Settings, Upload, Users, UsersRound,
} from 'lucide-react'
import type { UserRole } from '@khodal/db/types'

export interface NavItem {
  href: string
  label: string
  icon: React.ComponentType<{ className?: string }>
  roles?: UserRole[]
  shortcut?: string
}

export interface NavSection {
  label: string
  items: NavItem[]
}

export const NAV_SECTIONS: NavSection[] = [
  {
    label: 'Overview',
    items: [
      { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, shortcut: 'G D' },
    ],
  },
  {
    label: 'Revenue',
    items: [
      { href: '/deals', label: 'Deals & dues', icon: Handshake, shortcut: 'G L' },
      { href: '/invoices', label: 'Invoices', icon: FileText, shortcut: 'G I' },
      { href: '/reminders', label: 'Reminders', icon: FileSpreadsheet, roles: ['admin', 'accounts'] },
    ],
  },
  {
    label: 'Directory',
    items: [
      { href: '/properties', label: 'Properties', icon: MapPinHouse, shortcut: 'G P' },
      { href: '/builders', label: 'Builders', icon: Building2 },
      { href: '/customers', label: 'Customers', icon: Users, shortcut: 'G C' },
    ],
  },
  {
    label: 'Agency',
    items: [
      { href: '/staff', label: 'Staff', icon: UsersRound, roles: ['admin'] },
      { href: '/import', label: 'Import center', icon: Upload, roles: ['admin', 'accounts'] },
      { href: '/settings', label: 'Settings', icon: Settings, roles: ['admin'] },
    ],
  },
]

export function visibleSections(role: UserRole): NavSection[] {
  return NAV_SECTIONS
    .map((s) => ({ ...s, items: s.items.filter((i) => !i.roles || i.roles.includes(role)) }))
    .filter((s) => s.items.length > 0)
}
