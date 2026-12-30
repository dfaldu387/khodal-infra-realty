'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2 } from 'lucide-react'
import { Button } from '@khodal/ui/button'
import { Input } from '@khodal/ui/input'
import { Label } from '@khodal/ui/label'
import { completeInvite } from '@/app/actions/auth'

export function InviteForm({ token }: { token: string }) {
  const router = useRouter()
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setPending(true)
    setError(null)

    const result = await completeInvite({ token, password })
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
        <Label htmlFor="password">Password</Label>
        <Input
          id="password" type="password" value={password} required minLength={8} autoComplete="new-password"
          placeholder="At least 8 characters" onChange={(e) => setPassword(e.target.value)}
        />
      </div>

      {error && <p className="rounded-md border border-danger-line bg-danger-soft px-3 py-2 text-[13px] text-danger-text">{error}</p>}

      <Button type="submit" className="w-full" disabled={pending}>
        {pending && <Loader2 className="animate-spin" />}
        Join
      </Button>
    </form>
  )
}
