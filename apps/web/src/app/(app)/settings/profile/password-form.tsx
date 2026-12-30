'use client'

import * as React from 'react'
import { KeyRound, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@khodal/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@khodal/ui/card'
import { Input } from '@khodal/ui/input'
import { Label } from '@khodal/ui/label'
import { changePassword } from '@/app/actions/auth'

const EMPTY = { currentPassword: '', newPassword: '', confirm: '' }

const FIELDS = [
  { key: 'currentPassword', label: 'Current password', autoComplete: 'current-password' },
  { key: 'newPassword', label: 'New password', autoComplete: 'new-password' },
  { key: 'confirm', label: 'Confirm new password', autoComplete: 'new-password' },
] as const

export function PasswordForm({ email }: { email: string }) {
  const [form, setForm] = React.useState(EMPTY)
  const [error, setError] = React.useState<string | null>(null)
  const [pending, setPending] = React.useState(false)

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault()
    if (form.newPassword !== form.confirm) {
      setError('The new passwords do not match.')
      return
    }

    setPending(true)
    setError(null)
    const result = await changePassword({
      currentPassword: form.currentPassword, newPassword: form.newPassword,
    })
    setPending(false)

    if (!result.ok) { setError(result.error); return }
    setForm(EMPTY)
    toast.success(result.message ?? 'Password changed.')
  }

  return (
    <form onSubmit={onSubmit} className="max-w-xl space-y-5 px-6 pb-6">
      <Card>
        <CardHeader className="pb-0"><CardTitle>Change password</CardTitle></CardHeader>
        <CardContent className="space-y-4 pt-4">
          {/* Lets password managers update the right account. */}
          <input type="text" name="username" autoComplete="username" value={email} readOnly hidden />

          {FIELDS.map(({ key, label, autoComplete }) => (
            <div key={key} className="space-y-1.5">
              <Label htmlFor={key}>{label}</Label>
              <Input
                id={key} type="password" required autoComplete={autoComplete}
                minLength={key === 'currentPassword' ? undefined : 8}
                value={form[key]}
                onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
              />
            </div>
          ))}
          <p className="text-muted-foreground text-[12px]">
            At least 8 characters. Your other devices will be signed out.
          </p>

          {error && (
            <p role="alert" className="rounded-md border border-danger-line bg-danger-soft px-3 py-2 text-[13px] text-danger-text">
              {error}
            </p>
          )}
        </CardContent>
      </Card>

      <Button type="submit" disabled={pending}>
        {pending ? <Loader2 className="animate-spin" /> : <KeyRound />}
        Change password
      </Button>
    </form>
  )
}
