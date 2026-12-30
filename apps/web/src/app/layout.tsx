import type { Metadata, Viewport } from 'next'
import { Toaster } from '@khodal/ui/sonner'
import { ThemeProvider, themeInitScript } from '@/components/theme-provider'
import { TooltipProvider } from '@khodal/ui/tooltip'
import './globals.css'

export const metadata: Metadata = {
  title: {
    default: 'Khodal Infra & Realty',
    template: '%s · Khodal Infra & Realty',
  },
  description:
    'Agency fee, invoice and payment-reminder CRM for property brokerages. Track dues, chase them automatically, settle them in one click.',
  applicationName: 'Khodal Infra & Realty',
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f7f7f4' },
    { media: '(prefers-color-scheme: dark)', color: '#131c20' },
  ],
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN" data-theme="light" data-accent="emerald" suppressHydrationWarning>
      <head>
        {/* Sets data-theme/data-accent before paint, so there is no flash. */}
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="font-sans antialiased">
        <ThemeProvider>
          <TooltipProvider delayDuration={300}>
            {children}
          </TooltipProvider>
          <Toaster />
        </ThemeProvider>
      </body>
    </html>
  )
}
