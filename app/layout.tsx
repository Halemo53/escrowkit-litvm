import type { Metadata } from 'next';
import { Inter, JetBrains_Mono } from 'next/font/google';
import './globals.css';

const inter = Inter({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-inter',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'EscrowKit — LitVM Escrow Infrastructure Toolkit',
  description:
    'Developer-facing escrow infrastructure layer for LitVM (Litecoin zkRollup) — deploy, preview, and integrate trust-minimized zkLTC escrow contracts.',
  openGraph: {
    title: 'EscrowKit — LitVM Escrow Infrastructure Toolkit',
    description:
      'Developer-facing escrow infrastructure layer for LitVM (Litecoin zkRollup) — deploy, preview, and integrate trust-minimized zkLTC escrow contracts.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'EscrowKit — LitVM Escrow Infrastructure Toolkit',
    description:
      'Developer-facing escrow infrastructure layer for LitVM (Litecoin zkRollup) — deploy, preview, and integrate trust-minimized zkLTC escrow contracts.',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${jetbrainsMono.variable} dark`}>
      <body
        suppressHydrationWarning
        className="bg-[#0A0A0B] text-[#F5F5F7] font-sans antialiased selection:bg-[#C6F432]/25 selection:text-[#F5F5F7]"
      >
        {children}
      </body>
    </html>
  );
}
