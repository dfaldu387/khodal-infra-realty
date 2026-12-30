'use client'

import * as React from 'react'
import { useRouter } from 'next/navigation'
import { Loader2, Save } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@khodal/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@khodal/ui/card'
import { Input } from '@khodal/ui/input'
import { Label } from '@khodal/ui/label'
import { RoleBadge } from '@/components/status-badge'
import { updateOwnProfile } from '@/app/actions/staff'
import { ROLE_META } from '@/lib/constants'
import type { Profile } from '@khodal/db/types'

export function ProfileForm({ profile, email }: { profile: Profile; email: string }) {
  const router = useRouter()
  const [form, setForm] = React.useState({
    full_name: profile.full_name,
    phone: profile.phone ?? '',
  })
  const [pending, setPending] = React.useState(false)

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault()
    setPending(true)
    const result = await updateOwnProfile(form)
    setPending(false)

    if (result.ok) { toast.success(result.message ?? 'Saved.'); router.refresh() }
    else toast.error(result.error)
  }

  return (
    <form onSubmit={onSubmit} className="max-w-xl space-y-5 p-6">
      <Card>
        <CardHeader className="pb-0"><CardTitle>Your details</CardTitle></CardHeader>
        <CardContent className="space-y-4 pt-4">
          <div className="space-y-1.5">
            <Label htmlFor="full_name">Name</Label>
            <Input
              id="full_name" required value={form.full_name}
              onChange={(e) => setForm((f) => ({ ...f, full_name: e.target.value }))}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="phone">Phone</Label>
            <Input
              id="phone" value={form.phone}
              onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="email">Email</Label>
            <Input id="email" value={email} disabled />
            <p className="text-muted-foreground text-[12px]">
              Sign-in email cannot be changed here — ask an admin.
            </p>
          </div>

          <div className="space-y-1.5">
            <Label>Role</Label>
            <div className="flex items-center gap-2">
              <RoleBadge role={profile.role} />
              <span className="text-muted-foreground text-[13px]">{ROLE_META[profile.role].description}</span>
            </div>
          </div>
        </CardContent>
      </Card>

      <Button type="submit" disabled={pending}>
        {pending ? <Loader2 className="animate-spin" /> : <Save />}
        Save profile
      </Button>
    </form>
  )
}
