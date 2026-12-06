import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";

import { SolaryProviders } from "@/components/providers/SolaryProviders";

import "./globals.css";

// WHY: Satoshi's ITF Free Font License allows use on our own site but not redistribution of the
// font file, so it is not committed here: the Fontshare API serves it and DM Sans is the fallback.
const SATOSHI_STYLESHEET = "https://api.fontshare.com/v2/css?f[]=satoshi@1&display=swap";

// WHY: self-hosted (OFL, ./fonts/OFL-*.txt) so the build no longer depends on Google Fonts;
// DM Sans pinned at opsz 9 and JetBrains Mono cut down to latin, like the files Google served.
const dmSans = localFont({
  src: "./fonts/DMSans-Variable.woff2",
  weight: "100 1000",
  style: "normal",
  variable: "--font-solary-sans",
  display: "swap",
});

const jetbrainsMono = localFont({
  src: "./fonts/JetBrainsMono-Variable.woff2",
  weight: "100 800",
  style: "normal",
  variable: "--font-solary-mono",
  display: "swap",
});

const title = "Solary — Solana Wealth, Perps & Prediction Risk";
const description =
  "Modern non-custodial wealth & risk app for Solana Spot, Perps & Prediction Markets. Track true net worth, preview liquidation horizons, and protect positions in one tap.";

export const metadata: Metadata = {
  title,
  description,
  openGraph: { title, description, type: "website", siteName: "Solary" },
  twitter: { card: "summary_large_image", title, description },
  manifest: "/manifest.json",
  icons: {
    icon: "/favicon.svg",
    apple: "/icon.svg",
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Solary",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F5F7FA" },
    { media: "(prefers-color-scheme: dark)", color: "#090B0F" },
  ],
};

/**
 * Root application layout for Solary PWA.
 * Pairs Satoshi Variable (display & balances, served by the Fontshare API) with self-hosted
 * DM Sans (UI copy) and JetBrains Mono (Solana addresses).
 */
export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${dmSans.variable} ${jetbrainsMono.variable}`}
      suppressHydrationWarning
    >
      <head>
        <link rel="preconnect" href="https://api.fontshare.com" />
        <link rel="preconnect" href="https://cdn.fontshare.com" crossOrigin="" />
        <link rel="stylesheet" href={SATOSHI_STYLESHEET} />
      </head>
      <body className="min-h-screen bg-[var(--solary-ground)] text-[var(--solary-ink)]">
        <SolaryProviders>{children}</SolaryProviders>
      </body>
    </html>
  );
}
