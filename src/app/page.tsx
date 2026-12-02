import { getServerEnvStatus } from "@/lib/env";

/**
 * Initial Task 1 landing shell confirming workspace & server key configuration.
 * Replaced by the full modular Solary dashboard in Tasks 4 & 5.
 */
export default function HomePage() {
  const status = getServerEnvStatus();

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-5 py-12">
      <div className="space-y-6 rounded-3xl border border-[var(--solary-border)] bg-[var(--solary-surface)] p-6">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--solary-ink)] text-[#F59E0B]">
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
            >
              <circle cx="12" cy="12" r="4" />
              <path d="M12 2.5v2M12 19.5v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2.5 12h2M19.5 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
            </svg>
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight">Solary</h1>
            <p className="text-xs text-[var(--solary-ink-2)]">
              Solana Perps &amp; Prediction Wealth Intelligence
            </p>
          </div>
        </div>

        <div className="divide-y divide-[var(--solary-divider)] text-sm">
          <div className="flex items-center justify-between py-3">
            <span className="text-[var(--solary-ink-2)]">OrbitFlare Mainnet RPC</span>
            <span
              className={`font-semibold ${
                status.hasOrbitFlareRpc
                  ? "text-[var(--solary-green)]"
                  : "text-[var(--solary-amber)]"
              }`}
            >
              {status.hasOrbitFlareRpc ? "Configured" : "Pending in .env.local"}
            </span>
          </div>
          <div className="flex items-center justify-between py-3">
            <span className="text-[var(--solary-ink-2)]">Jupiter API Key</span>
            <span
              className={`font-semibold ${
                status.hasJupiterApiKey
                  ? "text-[var(--solary-green)]"
                  : "text-[var(--solary-amber)]"
              }`}
            >
              {status.hasJupiterApiKey ? "Configured" : "Pending in .env.local"}
            </span>
          </div>
          <div className="flex items-center justify-between py-3">
            <span className="text-[var(--solary-ink-2)]">Phoenix Perps API</span>
            <span className="font-semibold text-[var(--solary-green)]">Ready</span>
          </div>
        </div>
      </div>
    </main>
  );
}
