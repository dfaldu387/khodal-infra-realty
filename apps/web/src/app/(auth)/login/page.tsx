import type { Metadata } from 'next'
import Link from 'next/link'
import { redirectIfSignedIn } from '@/lib/auth'
import { LoginForm } from './login-form'

export const metadata: Metadata = { title: 'Sign in' }

export default async function LoginPage({
  searchParams,
}: { searchParams: Promise<{ next?: string; error?: string }> }) {
  await redirectIfSignedIn()
  const { next, error } = await searchParams

  return (
    <div>
      <div className="mb-7">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/khodal-lockup.png" alt="Khodal Infra & Realty" className="mb-6 h-9 w-auto object-contain dark:hidden" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/khodal-lockup-dark.png" alt="" aria-hidden className="mb-6 hidden h-9 w-auto object-contain dark:block" />
        <h1 className="text-xl font-semibold tracking-tight">Sign in</h1>
        <p className="text-muted-foreground mt-1 text-[13px]">
          Welcome back. Pick up where the ledger left off.
        </p>
      </div>

      {error === 'deactivated' && (
        <p className="mb-4 rounded-md border border-warning-line bg-warning-soft px-3 py-2 text-[13px] text-warning-text">
          That account has been deactivated. Ask an admin to restore it.
        </p>
      )}

      <LoginForm nextPath={next} />

      <p className="text-muted-foreground mt-6 text-center text-[13px]">
        New agency?{' '}
        <Link href="/signup" className="text-foreground font-medium underline-offset-4 hover:underline">
          Create an account
        </Link>
      </p>
    </div>
  )
}
