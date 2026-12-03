import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";

import { SolaryProviders } from "@/components/providers/SolaryProviders";

import "./globals.css";

// POURQUOI: Satoshi (Fontshare, licence libre ITF) reproduit les proportions néo-grotesques
// géométriques d'Aeonik Pro (utilisé par Revolut) tout en étant auto-hébergé sans latence CDN.
const satoshi = localFont({
  src: "./fonts/Satoshi-Variable.woff2",
  weight: "300 900",
  style: "normal",
  variable: "--font-solary-display",
  display: "swap",
});

// POURQUOI: auto-hébergées (OFL, ./fonts/OFL-*.txt) pour que le build ne dépende plus de Google Fonts ;
// DM Sans figée à opsz 9 et JetBrains Mono réduite au latin, comme les fichiers que servait Google.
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

export const metadata: Metadata = {
  title: "Solary — Solana Wealth, Perps & Prediction Risk",
  description:
    "Modern non-custodial wealth & risk app for Solana Spot, Perps & Prediction Markets. Track true net worth, preview liquidation horizons, and protect positions in one tap.",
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
    { media: "(prefers-color-scheme: light)", color: "#F5F7FA" },
    { media: "(prefers-color-scheme: dark)", color: "#090B0F" },
  ],
};

/**
 * Root application layout for Solary Consumer FinTech PWA.
 * Pairs self-hosted Satoshi Variable (Revolut/Aeonik-grade display & balances)
 * with DM Sans (clean dense financial UI copy) and JetBrains Mono (Solana addresses).
 */
export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${satoshi.variable} ${dmSans.variable} ${jetbrainsMono.variable}`}
      suppressHydrationWarning
    >
      <body className="min-h-screen bg-[var(--solary-ground)] text-[var(--solary-ink)]">
        <SolaryProviders>{children}</SolaryProviders>
      </body>
    </html>
  );
}
