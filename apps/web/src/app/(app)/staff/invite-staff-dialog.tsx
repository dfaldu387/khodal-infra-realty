'use client'

import * as React from 'react'
import { useRouter } from 'next/navigation'
import { Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@khodal/ui/dialog'
import { Button } from '@khodal/ui/button'
import { Input } from '@khodal/ui/input'
import { Label } from '@khodal/ui/label'
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@khodal/ui/select'
import { inviteStaff } from '@/app/actions/staff'
import { ROLE_META } from '@/lib/constants'
import type { UserRole } from '@khodal/db/types'

export function InviteStaffDialog({
  open, onOpenChange,
}: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const router = useRouter()
  const [form, setForm] = React.useState({
    full_name: '', email: '', role: 'agent' as UserRole, phone: '', commission_rate: '0',
  })
  const [pending, setPending] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const [link, setLink] = React.useState<string | null>(null)

  function set<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((f) => ({ ...f, [key]: value }))
  }

  function changeOpen(next: boolean) {
    if (!next) setLink(null)
    onOpenChange(next)
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault()
    setPending(true)
    setError(null)

    const result = await inviteStaff({ ...form, commission_rate: Number(form.commission_rate) })
    setPending(false)

    if (!result.ok) { setError(result.error); return }

    setForm({ full_name: '', email: '', role: 'agent', phone: '', commission_rate: '0' })
    router.refresh()

    // No email went out: keep the dialog open so the link can be copied.
    if (result.data?.link) { setLink(result.data.link); return }

    toast.success(result.message ?? 'Invite sent.')
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Invite a teammate</DialogTitle>
          <DialogDescription>
            They get an email link. Their account is tied to this agency only.
          </DialogDescription>
        </DialogHeader>

        {link ? (
          <div className="space-y-4">
            <p className="text-[13px]">
              The email could not be sent. Share this link with them yourself. It works once and expires in 7 days.
            </p>
            <Input readOnly value={link} aria-label="Invite link" onFocus={(e) => e.target.select()} />
            <DialogFooter>
              <Button type="button" onClick={() => changeOpen(false)}>Done</Button>
            </DialogFooter>
          </div>
        ) : (
        <form onSubmit={onSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="full_name">Name *</Label>
            <Input id="full_name" required value={form.full_name} onChange={(e) => set('full_name', e.target.value)} placeholder="Nikunj Pandya" />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="email">Email *</Label>
            <Input id="email" type="email" required value={form.email} onChange={(e) => set('email', e.target.value)} placeholder="agent@agency.in" />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="role">Role</Label>
            <Select value={form.role} onValueChange={(v) => set('role', v as UserRole)}>
              <SelectTrigger id="role"><SelectValue /></SelectTrigger>
              <SelectContent>
                {(['admin', 'accounts', 'agent'] as UserRole[]).map((r) => (
                  <SelectItem key={r} value={r}>{ROLE_META[r].label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-muted-foreground text-[12px]">{ROLE_META[form.role].description}</p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="phone">Phone</Label>
              <Input id="phone" value={form.phone} onChange={(e) => set('phone', e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="commission">Commission %</Label>
              <Input
                id="commission" type="number" min="0" max="100" step="0.5" className="tabular"
                value={form.commission_rate} onChange={(e) => set('commission_rate', e.target.value)}
              />
            </div>
          </div>

          {error && <p className="rounded-md border border-danger-line bg-danger-soft px-3 py-2 text-[13px] text-danger-text">{error}</p>}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => changeOpen(false)} disabled={pending}>Cancel</Button>
            <Button type="submit" disabled={pending}>
              {pending && <Loader2 className="animate-spin" />}
              Send invite
            </Button>
          </DialogFooter>
        </form>
        )}
      </DialogContent>
    </Dialog>
  )
}
