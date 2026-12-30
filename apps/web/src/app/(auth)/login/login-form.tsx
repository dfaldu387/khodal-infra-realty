'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2 } from 'lucide-react'
import { Button } from '@khodal/ui/button'
import { Input } from '@khodal/ui/input'
import { Label } from '@khodal/ui/label'
import { signIn } from '@/app/actions/auth'

export function LoginForm({ nextPath }: { nextPath?: string }) {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setPending(true)
    setError(null)

    const result = await signIn({ email, password })
    if (!result.ok) {
      setError(result.error)
      setPending(false)
      return
    }

    router.push(nextPath && /^\/(?![/\\])/.test(nextPath) ? nextPath : '/dashboard')
    router.refresh()
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="email">Work email</Label>
        <Input
          id="email" type="email" value={email} required autoComplete="email"
          placeholder="you@agency.in" onChange={(e) => setEmail(e.target.value)}
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="password">Password</Label>
        <Input
          id="password" type="password" value={password} required autoComplete="current-password"
          placeholder="••••••••" onChange={(e) => setPassword(e.target.value)}
        />
      </div>

      {error && (
        <p className="rounded-md border border-danger-line bg-danger-soft px-3 py-2 text-[13px] text-danger-text">
          {error}
        </p>
      )}

      <Button type="submit" className="w-full" disabled={pending}>
        {pending && <Loader2 className="animate-spin" />}
        Sign in
      </Button>
    </form>
  )
}
