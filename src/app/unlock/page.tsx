"use client";

import { ArrowRight, Lock, ShieldCheck } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";

import { sanitizeReturnPath } from "@/lib/accessGate";

function SolarySunMark() {
  return (
    <svg
      width="32"
      height="32"
      viewBox="0 0 28 28"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <circle cx="14" cy="14" r="6" fill="#D97706" />
      <g stroke="#D97706" strokeWidth="2.1" strokeLinecap="round">
        <line x1="14" y1="2.2" x2="14" y2="5.1" />
        <line x1="14" y1="22.9" x2="14" y2="25.8" />
        <line x1="2.2" y1="14" x2="5.1" y2="14" />
        <line x1="22.9" y1="14" x2="25.8" y2="14" />
        <line x1="5.65" y1="5.65" x2="7.7" y2="7.7" />
        <line x1="20.3" y1="20.3" x2="22.35" y2="22.35" />
        <line x1="22.35" y1="5.65" x2="20.3" y2="7.7" />
        <line x1="7.7" y1="20.3" x2="5.65" y2="22.35" />
      </g>
    </svg>
  );
}

function UnlockForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    const trimmed = code.trim();
    if (!trimmed) {
      setError("Please enter your access code.");
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await fetch("/api/auth/unlock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: trimmed }),
      });

      const payload = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) {
        setError(payload.error ?? "Invalid access code.");
        return;
      }

      const target = sanitizeReturnPath(searchParams.get("next"));
      router.replace(target);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Network error. Please retry.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-[var(--solary-ground)] px-4 py-10 text-[var(--solary-ink)]">
      <div className="w-full max-w-md rounded-3xl border border-[var(--solary-border)] bg-[var(--solary-surface)] p-6 shadow-xs sm:p-8">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <SolarySunMark />
            <div>
              <span className="block text-base font-bold tracking-tight">Solary</span>
              <span className="block text-[11px] font-medium text-[var(--solary-ink-3)]">
                Solana Wealth &amp; Risk Cockpit
              </span>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-[var(--solary-amber-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--solary-amber)]">
            <Lock className="h-3 w-3" />
            Private Preview
          </span>
        </div>

        <h1 className="mt-6 text-2xl font-bold tracking-tight">Enter access code</h1>
        <p className="mt-1.5 text-sm leading-relaxed text-[var(--solary-ink-2)]">
          This preview build is invite-only while we gather trader feedback before the Solana
          hackathon release.
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label
              htmlFor="solary-access-code"
              className="block text-xs font-semibold text-[var(--solary-ink-2)]"
            >
              Access code
            </label>
            <input
              id="solary-access-code"
              type="password"
              autoComplete="current-password"
              autoFocus
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="Enter invite code..."
              className="mt-1.5 w-full rounded-2xl border border-[var(--solary-border)] bg-[var(--solary-ground)] px-4 py-3 text-sm font-medium tracking-wide text-[var(--solary-ink)] transition-colors outline-none placeholder:text-[var(--solary-ink-3)] focus:border-[var(--solary-ink)] focus:bg-white"
            />
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-2xl border border-[var(--solary-red)]/20 bg-[var(--solary-red-soft)] px-3.5 py-2.5 text-xs font-medium text-[var(--solary-red)]"
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[var(--solary-ink)] px-4 py-3 text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            <span>{isSubmitting ? "Verifying..." : "Enter Solary"}</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </form>

        <div className="mt-6 flex items-start gap-2.5 rounded-2xl border border-[var(--solary-divider)] bg-[var(--solary-ground)] p-3.5 text-xs leading-relaxed text-[var(--solary-ink-2)]">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--solary-green)]" />
          <span>
            <strong className="font-semibold text-[var(--solary-ink)]">
              No funded wallet needed:
            </strong>{" "}
            live Mainnet portfolios (Spot, Perps &amp; Predictions) and an interactive Showcase mode
            are ready to explore in Watch-Only.
          </span>
        </div>
      </div>
    </main>
  );
}

/**
 * Invite-only preview unlock screen shown when `SOLARY_ACCESS_CODE` is enabled.
 */
export default function UnlockPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-dvh items-center justify-center bg-[var(--solary-ground)] text-sm text-[var(--solary-ink-3)]">
          Loading Solary...
        </main>
      }
    >
      <UnlockForm />
    </Suspense>
  );
}
