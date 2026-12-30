import type { ReactNode } from 'react'
import { BarChart3, BellRing, FileText, ShieldCheck } from 'lucide-react'

const POINTS = [
  { icon: FileText, title: 'Invoices without Canva', body: 'Branded PDF the moment a deal closes — numbered, dated and watermarked once settled.' },
  { icon: BellRing, title: 'Reminders that chase for you', body: 'T-3, due date, +2 and +7 days. They stop the instant the money lands.' },
  { icon: BarChart3, title: 'One ledger, not five sheets', body: 'Dues, recoveries and agent attribution in a single view. Export to Excel any time.' },
  { icon: ShieldCheck, title: 'Separated by agency', body: 'Row-level security scopes every record to your organisation and role.' },
]

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="relative grid min-h-dvh lg:grid-cols-2">
      <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
        <div className="ambient-orb -top-32 -left-24 size-[32rem] bg-brand-500/25" />
        <div className="ambient-orb bottom-0 right-0 size-[30rem] bg-gold-600/12" />
      </div>
      <div className="flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-sm">{children}</div>
      </div>

      <div className="bg-card/60 relative hidden flex-col justify-center overflow-hidden border-l px-12 backdrop-blur-xl lg:flex">
        {/* Agency emblem, held well back so it reads as watermark, not art. */}
        <div
          aria-hidden
          className="pointer-events-none absolute -right-16 bottom-0 -z-10 h-[78%] w-[62%] bg-contain bg-right-bottom bg-no-repeat opacity-[0.07] dark:opacity-[0.12]"
          style={{ backgroundImage: 'url(/brand/khodal-mark.png)' }}
        />
        <div className="max-w-md">
          <p className="text-[11px] font-medium tracking-[0.18em] text-muted-foreground uppercase">
            Khodal Infra & Realty
          </p>
          <h2 className="mt-3 text-2xl leading-snug font-semibold tracking-tight text-foreground">
            Every agency fee, tracked from handshake to settled.
          </h2>
          <ul className="mt-9 space-y-6">
            {POINTS.map((p) => (
              <li key={p.title} className="flex gap-3.5">
                <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted ring-1 ring-border">
                  <p.icon className="size-4 text-brand-700 dark:text-brand-300" />
                </div>
                <div>
                  <p className="text-[13px] font-medium text-foreground">{p.title}</p>
                  <p className="mt-0.5 text-[13px] leading-relaxed text-muted-foreground">{p.body}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  )
}
