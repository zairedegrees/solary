import type { Metadata, Viewport } from "next";

import { SolaryProviders } from "@/components/providers/SolaryProviders";

import "./globals.css";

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
  themeColor: "#FAF9F6",
};

/**
 * Root application layout for Solary (mobile-first PWA + responsive desktop).
 */
export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[var(--solary-ground)] text-[var(--solary-ink)]">
        <SolaryProviders>{children}</SolaryProviders>
      </body>
    </html>
  );
}
