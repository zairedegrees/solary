import type { NextConfig } from "next";
import path from "path";

// WHY: Solana SDKs (@solana/web3.js, @coral-xyz/anchor) can reference optional Node modules
// on the client; we externalize them and disable the unneeded polyfills to keep the Next.js
// bundle fast and free of webpack/turbopack errors.
// outputFileTracingRoot pins the root to the solary folder (avoids the multi-lockfile warning).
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
