import type { Metadata } from 'next'
import Link from 'next/link'
import { redirectIfSignedIn } from '@/lib/auth'
import { SignupForm } from './signup-form'

export const metadata: Metadata = { title: 'Create your agency' }

export default async function SignupPage() {
  await redirectIfSignedIn()

  return (
    <div>
      <div className="mb-7">
        <div className="bg-primary text-primary-foreground mb-5 flex size-9 items-center justify-center rounded-lg text-sm font-semibold">
          FP
        </div>
        <h1 className="text-xl font-semibold tracking-tight">Create your agency</h1>
        <p className="text-muted-foreground mt-1 text-[13px]">
          You become the admin. Invite your team once you are in.
        </p>
      </div>

      <SignupForm />

      <p className="text-muted-foreground mt-6 text-center text-[13px]">
        Already have an account?{' '}
        <Link href="/login" className="text-foreground font-medium underline-offset-4 hover:underline">
          Sign in
        </Link>
      </p>
    </div>
  )
}
