import type { Metadata, Viewport } from 'next';
import { IBM_Plex_Mono } from 'next/font/google';
import localFont from 'next/font/local';
import type { ReactNode } from 'react';
import { AudioProvider } from '@/components/audio/AudioProvider';
import { BootShell } from '@/components/motion/BootShell';
import { MotionProvider } from '@/components/motion/MotionProvider';
import { SITE_CONFIG } from '@/config/site';
import './globals.css';

// Load only actively used weights (400 & 500) to trim cold-load preloaded font bytes
const switzer = localFont({
  src: [
    {
      path: './fonts/Switzer-Regular.woff2',
      weight: '400',
      style: 'normal',
    },
    {
      path: './fonts/Switzer-Medium.woff2',
      weight: '500',
      style: 'normal',
    },
  ],
  variable: '--font-switzer',
  display: 'swap',
  preload: true,
});

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ['latin'],
  weight: ['400', '500'],
  variable: '--font-ibm-plex-mono',
  display: 'swap',
  preload: true,
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_CONFIG.url),
  title: {
    default: `${SITE_CONFIG.name} — ${SITE_CONFIG.role}`,
    template: `%s — ${SITE_CONFIG.name}`,
  },
  description: SITE_CONFIG.description,
  openGraph: {
    type: 'website',
    locale: 'en_US',
    url: SITE_CONFIG.url,
    title: `${SITE_CONFIG.name} — ${SITE_CONFIG.role}`,
    description: SITE_CONFIG.description,
    siteName: SITE_CONFIG.name,
  },
  robots: {
    index: true,
    follow: true,
  },
};

export const viewport: Viewport = {
  themeColor: '#0D0D0F',
  colorScheme: 'dark',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${switzer.variable} ${ibmPlexMono.variable} bg-canvas text-ink`}
    >
      <body className="bg-canvas text-ink font-sans antialiased">
        <BootShell />
        <AudioProvider>
          <MotionProvider>{children}</MotionProvider>
        </AudioProvider>
      </body>
    </html>
  );
}
