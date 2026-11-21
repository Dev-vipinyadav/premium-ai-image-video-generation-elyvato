import { Analytics } from '@vercel/analytics/next'
import type { Metadata, Viewport } from 'next'
import './globals.css'
import './auth.css'

export const metadata: Metadata = {
  title: {
    default: 'Trivi — AI creative workspace',
    template: '%s | Trivi',
  },
  description: 'A premium workspace for creating cinematic AI images and videos.',
  generator: 'v0.app',
  icons: {
    icon: '/trivi-logo.jpeg',
    apple: '/trivi-logo.png',
  },
}

export const viewport: Viewport = {
  colorScheme: 'light dark',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: 'white' },
    { media: '(prefers-color-scheme: dark)', color: 'black' },
  ],
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en">
      <body className="antialiased" suppressHydrationWarning>
        {children}
        {process.env.NODE_ENV === 'production' && <Analytics />}
      </body>
    </html>
  )
}
