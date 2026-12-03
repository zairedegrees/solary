import type { Metadata, Viewport } from "next";
import { JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";

import { SolaryProviders } from "@/components/providers/SolaryProviders";

import "./globals.css";

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-solary-sans",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-solary-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Solary — Solana Perps & Prediction Wealth Intelligence",
  description:
    "Audit hidden perp fees, visualize unified cross-protocol risk, and protect your Solana portfolio in one tap.",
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
    { media: "(prefers-color-scheme: light)", color: "#FAF9F6" },
    { media: "(prefers-color-scheme: dark)", color: "#0B0C0F" },
  ],
};

/**
 * Root application layout for Solary (mobile-first PWA + responsive desktop).
 * Self-hosts Plus Jakarta Sans (UI) and JetBrains Mono (financial numbers & prices) via next/font.
 */
export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${plusJakartaSans.variable} ${jetbrainsMono.variable}`}
      suppressHydrationWarning
    >
      <body className="min-h-screen bg-[var(--solary-ground)] text-[var(--solary-ink)]">
        <SolaryProviders>{children}</SolaryProviders>
      </body>
    </html>
  );
}
