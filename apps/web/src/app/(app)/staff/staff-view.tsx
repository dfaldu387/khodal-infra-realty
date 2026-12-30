'use client'

import * as React from 'react'
import { useRouter } from 'next/navigation'
import { Loader2, Plus, UserPlus } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@khodal/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@khodal/ui/card'
import { Avatar, AvatarFallback, AvatarImage } from '@khodal/ui/avatar'
import { Switch } from '@khodal/ui/switch'
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@khodal/ui/select'
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@khodal/ui/table'
import { EmptyState } from '@/components/empty-state'
import { RoleBadge } from '@/components/status-badge'
import { InviteStaffDialog } from './invite-staff-dialog'
import { updateStaff } from '@/app/actions/staff'
import { formatCurrency, formatDate, initials } from '@/lib/format'
import { ROLE_META } from '@/lib/constants'
import type { Profile, UserRole } from '@khodal/db/types'

type Row = Profile & { deal_count: number; fees_closed: number }

export function StaffView({
  staff, currentUserId,
}: { staff: Row[]; currentUserId: string }) {
  const router = useRouter()
  const [inviteOpen, setInviteOpen] = React.useState(false)
  const [busy, setBusy] = React.useState<string | null>(null)

  async function apply(id: string, patch: Record<string, unknown>) {
    setBusy(id)
    const result = await updateStaff(id, patch)
    setBusy(null)
    if (result.ok) { toast.success(result.message ?? 'Saved.'); router.refresh() }
    else toast.error(result.error)
  }

  return (
    <div className="space-y-5 p-6">
      <div className="flex items-center justify-between">
        <p className="text-muted-foreground text-[13px]">
          <span className="text-foreground font-medium">{staff.filter((s) => s.is_active).length}</span> active
          {staff.some((s) => !s.is_active) && ` · ${staff.filter((s) => !s.is_active).length} deactivated`}
        </p>
        <Button size="sm" onClick={() => setInviteOpen(true)}><Plus /> Invite teammate</Button>
      </div>

      <div className="bg-card overflow-hidden rounded-xl border">
        {staff.length === 0 ? (
          <EmptyState
            icon={UserPlus}
            title="No team members yet"
            description="Invite your agents and accounts staff. Each one gets their own sign-in scoped to this agency."
            action={<Button size="sm" onClick={() => setInviteOpen(true)}><Plus /> Invite teammate</Button>}
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="bg-muted">
                <TableHead className="pl-4">Member</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Phone</TableHead>
                <TableHead className="text-right">Deals</TableHead>
                <TableHead className="text-right">Fees closed</TableHead>
                <TableHead className="text-right">Commission</TableHead>
                <TableHead>Joined</TableHead>
                <TableHead className="pr-4 text-right">Active</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {staff.map((member) => (
                <TableRow key={member.id} className={member.is_active ? undefined : 'opacity-60'}>
                  <TableCell className="pl-4">
                    <div className="flex items-center gap-2.5">
                      <Avatar className="size-7">
                        {member.avatar_url && <AvatarImage src={member.avatar_url} alt={member.full_name} />}
                        <AvatarFallback>{initials(member.full_name || member.email)}</AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <p className="truncate text-[13px] font-medium">
                          {member.full_name || '—'}
                          {member.id === currentUserId && (
                            <span className="text-muted-foreground ml-1.5 font-normal">(you)</span>
                          )}
                        </p>
                        <p className="text-muted-foreground truncate text-[12px]">{member.email}</p>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>
                    <Select
                      value={member.role}
                      disabled={busy === member.id}
                      onValueChange={(v) => apply(member.id, { role: v as UserRole })}
                    >
                      <SelectTrigger size="sm" className="w-[130px]">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {(['admin', 'accounts', 'agent'] as UserRole[]).map((r) => (
                          <SelectItem key={r} value={r}>{ROLE_META[r].label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </TableCell>
                  <TableCell className="tabular text-[13px]">{member.phone ?? '—'}</TableCell>
                  <TableCell className="tabular text-right">{member.deal_count}</TableCell>
                  <TableCell className="tabular text-right font-medium">
                    {formatCurrency(member.fees_closed)}
                  </TableCell>
                  <TableCell className="tabular text-muted-foreground text-right text-[13px]">
                    {member.commission_rate > 0 ? `${member.commission_rate}%` : '—'}
                  </TableCell>
                  <TableCell className="text-muted-foreground text-[13px]">
                    {formatDate(member.created_at.slice(0, 10), 'MMM yyyy')}
                  </TableCell>
                  <TableCell className="pr-4 text-right">
                    {busy === member.id ? (
                      <Loader2 className="ml-auto size-4 animate-spin" />
                    ) : (
                      <Switch
                        checked={member.is_active}
                        onCheckedChange={(v) => apply(member.id, { is_active: v })}
                      />
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>

      <Card>
        <CardHeader className="pb-0"><CardTitle>What each role can reach</CardTitle></CardHeader>
        <CardContent className="grid gap-3 pt-3 sm:grid-cols-3">
          {(['admin', 'accounts', 'agent'] as UserRole[]).map((role) => (
            <div key={role} className="rounded-lg border p-3">
              <RoleBadge role={role} />
              <p className="text-muted-foreground mt-2 text-[13px] leading-relaxed">
                {ROLE_META[role].description}
              </p>
            </div>
          ))}
        </CardContent>
      </Card>

      <InviteStaffDialog open={inviteOpen} onOpenChange={setInviteOpen} />
    </div>
  )
}
