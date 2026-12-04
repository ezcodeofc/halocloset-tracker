import type { Metadata, Viewport } from 'next';
import './globals.css';
import './mobile-redesign.css';
import './theme.css';
import './auth.css';
import './inventory.css';
import './sales.css';
import './secondary.css';
import { ThemeProvider } from '@/components/theme';
import { themeScript } from '@/lib/theme';
export const metadata: Metadata = {
  title: 'HaloCloset Tracker · A little more in control',
  description: 'Private stock, sales and bookkeeping for your resale business.',
  manifest: '/manifest.webmanifest',
  appleWebApp: { capable: true, statusBarStyle: 'default', title: 'HaloCloset' },
  icons: { icon: '/icon.svg', apple: '/icon-192.png' },
};
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-GB" suppressHydrationWarning>
      <head>
        <script id="halocloset-theme" dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
