import type { Metadata, Viewport } from 'next';
import { GOOGLE_SITE_VERIFICATION, GTM_ENABLED, GTM_ID, GTM_INIT_SCRIPT } from '@/lib/analytics';
import { bricolage, caveat, inter } from '@/lib/fonts';
import { SITE_DESCRIPTION, SITE_NAME, SITE_URL } from '@/lib/site';
import { Providers } from './providers';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: `${SITE_NAME} — Earn from small tasks, or get them done`, template: `%s · ${SITE_NAME}` },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  keywords: [
    'microtask',
    'micro jobs',
    'earn money online',
    'online tasks',
    'small tasks',
    'freelancing Bangladesh',
    'earn with bKash',
    'surveys',
    'data entry',
    'app testing',
    'website testing',
    'crowdsourcing',
    'hire workers online',
  ],
  category: 'business',
  openGraph: {
    type: 'website',
    siteName: SITE_NAME,
    locale: 'en_US',
    url: '/',
    title: `${SITE_NAME} — Earn from small tasks, or get them done`,
    description: SITE_DESCRIPTION,
  },
  twitter: {
    card: 'summary_large_image',
    title: `${SITE_NAME} — Earn from small tasks, or get them done`,
    description: SITE_DESCRIPTION,
  },
  robots: { index: true, follow: true, googleBot: { index: true, follow: true, 'max-image-preview': 'large', 'max-snippet': -1 } },
  // Google Search Console "HTML tag" method: server-rendered, so Google's verifier sees it without running JS.
  verification: GOOGLE_SITE_VERIFICATION ? { google: GOOGLE_SITE_VERIFICATION } : undefined,
  formatDetection: { telephone: false },
};

export const viewport: Viewport = { themeColor: '#004488' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className={`${bricolage.variable} ${inter.variable} ${caveat.variable}`}>
      <head>
        {/* Enable hide-before-animate only when JS runs and motion is allowed (GSAP takes over). */}
        <script
          dangerouslySetInnerHTML={{
            __html: "if(!window.matchMedia('(prefers-reduced-motion: reduce)').matches)document.documentElement.classList.add('motion')",
          }}
        />
        {GTM_ENABLED ? (
          <>
            {/* Google Tag Manager (also delivers GA4). Client-side navigations are tracked by GA4's history events. */}
            <script dangerouslySetInnerHTML={{ __html: GTM_INIT_SCRIPT }} />
            <script async src={`https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(GTM_ID)}`} />
          </>
        ) : null}
      </head>
      <body className="bg-surface">
        {GTM_ENABLED ? (
          <noscript>
            <iframe
              title="Google Tag Manager"
              src={`https://www.googletagmanager.com/ns.html?id=${encodeURIComponent(GTM_ID)}`}
              height="0"
              width="0"
              style={{ display: 'none', visibility: 'hidden' }}
            />
          </noscript>
        ) : null}
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
