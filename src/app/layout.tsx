import type { Metadata, Viewport } from "next";
import { IBM_Plex_Mono, Space_Grotesk } from "next/font/google";

import { SolaryProviders } from "@/components/providers/SolaryProviders";

import "./globals.css";

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-solary-sans",
  display: "swap",
});

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-solary-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Solary — Solana Perps & Prediction Wealth Instrument",
  description:
    "Swiss-precision risk instrument for Solana Spot, Perps & Prediction Markets. Audit hidden carry, scrub live liquidation horizons, and hedge non-custodially.",
  manifest: "/manifest.json",
  icons: {
    icon: "/icon.svg",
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
    { media: "(prefers-color-scheme: light)", color: "#F4F2EC" },
    { media: "(prefers-color-scheme: dark)", color: "#0A0A0B" },
  ],
};

/**
 * Root application layout for Solary Swiss Instrument PWA.
 * Self-hosts Space Grotesk (display/UI) and IBM Plex Mono (precision telemetry) via next/font.
 */
export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${spaceGrotesk.variable} ${ibmPlexMono.variable}`}
      suppressHydrationWarning
    >
      <body className="min-h-screen bg-[var(--solary-ground)] text-[var(--solary-ink)]">
        <SolaryProviders>{children}</SolaryProviders>
      </body>
    </html>
  );
}
