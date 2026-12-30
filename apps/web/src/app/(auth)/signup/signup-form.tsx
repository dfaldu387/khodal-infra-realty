'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2 } from 'lucide-react'
import { Button } from '@khodal/ui/button'
import { Input } from '@khodal/ui/input'
import { Label } from '@khodal/ui/label'
import { signUp } from '@/app/actions/auth'

export function SignupForm() {
  const router = useRouter()
  const [form, setForm] = useState({ orgName: '', fullName: '', email: '', password: '' })
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  function set(key: keyof typeof form) {
    return (e: React.ChangeEvent<HTMLInputElement>) =>
      setForm((f) => ({ ...f, [key]: e.target.value }))
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (form.password.length < 8) {
      setError('Use at least 8 characters for the password.')
      return
    }

    setPending(true)
    setError(null)

    const result = await signUp(form)
    if (!result.ok) {
      setError(result.error)
      setPending(false)
      return
    }

    router.push('/dashboard')
    router.refresh()
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="orgName">Agency name</Label>
        <Input id="orgName" value={form.orgName} required placeholder="Khodal Infra &amp; Realty" onChange={set('orgName')} />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="fullName">Your name</Label>
        <Input id="fullName" value={form.fullName} required placeholder="Harsh Vekariya" onChange={set('fullName')} />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="email">Work email</Label>
        <Input id="email" type="email" value={form.email} required autoComplete="email" placeholder="you@agency.in" onChange={set('email')} />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="password">Password</Label>
        <Input id="password" type="password" value={form.password} required autoComplete="new-password" placeholder="At least 8 characters" onChange={set('password')} />
      </div>

      {error && <p className="rounded-md border border-danger-line bg-danger-soft px-3 py-2 text-[13px] text-danger-text">{error}</p>}

      <Button type="submit" className="w-full" disabled={pending}>
        {pending && <Loader2 className="animate-spin" />}
        Create agency
      </Button>
    </form>
  )
}
