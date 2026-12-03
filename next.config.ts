import type { NextConfig } from "next";
import path from "path";

// POURQUOI: Les SDKs Solana (@solana/web3.js, @coral-xyz/anchor) peuvent référencer
// des modules Node optionnels côté client ; on externalise/désactive les polyfills inutiles
// pour garder un bundle Next.js rapide et sans erreurs webpack/turbopack.
// outputFileTracingRoot fixe la racine au dossier solary (évite le warning multi-lockfile).
const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  outputFileTracingRoot: path.join(__dirname),
  // No script-src: wallet extensions inject scripts into the page.
  headers: async () => [
    {
      source: "/:path*",
      headers: [
        { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "X-Content-Type-Options", value: "nosniff" },
      ],
    },
  ],
  serverExternalPackages: ["@coral-xyz/anchor", "@ellipsis-labs/rise"],
  webpack: (config) => {
    config.externals.push("pino-pretty", "lokijs", "encoding");
    return config;
  },
};

export default nextConfig;
