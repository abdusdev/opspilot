import type { Metadata, Viewport } from 'next';
import { cookies } from 'next/headers';
import type { ReactNode } from 'react';
import { SiteHeader } from '@/components/site-header';
import { sessionUser } from '@/lib/server/session-user';
import '@fontsource-variable/atkinson-hyperlegible-next';
import '@fontsource-variable/atkinson-hyperlegible-mono';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'OpsPilot', template: '%s | OpsPilot' },
  description: 'What broke, why, and the fix waiting for your approval.',
};

export const viewport: Viewport = { width: 'device-width', initialScale: 1 };

export default async function RootLayout({ children }: { children: ReactNode }) {
  const user = await sessionUser(await cookies());
  return (
    <html lang="en">
      <body>
        <a className="skip-link" href="#content">
          Skip to content
        </a>
        <SiteHeader user={user} />
        <main id="content" tabIndex={-1} className="page">
          {children}
        </main>
      </body>
    </html>
  );
}
