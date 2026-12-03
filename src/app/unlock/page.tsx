"use client";

import { ArrowRight, Lock, Moon, ShieldCheck, Sun } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";

import { sanitizeReturnPath } from "@/lib/accessGate";
import { getCopy } from "@/lib/i18n";
import { useWorkspaceStore } from "@/stores/workspaceStore";

function SolaryReticleMark() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="4.5" fill="var(--solary-accent)" />
      <circle
        cx="12"
        cy="12"
        r="9.5"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeOpacity="0.45"
      />
      <path d="M12 0.5V4M12 20V23.5M0.5 12H4M20 12H23.5" stroke="currentColor" strokeWidth="1.4" />
    </svg>
  );
}

function UnlockForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { theme, toggleTheme, locale, toggleLocale } = useWorkspaceStore();
  const copy = getCopy(locale);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.lang = locale;
  }, [theme, locale]);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    const trimmed = code.trim();
    if (!trimmed) {
      setError(
        locale === "fr" ? "Veuillez entrer votre code d'accès." : "Please enter your access code."
      );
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
      <div className="w-full max-w-md border border-[var(--solary-border)] bg-[var(--solary-surface)]">
        {/* Top Instrument Strip */}
        <div className="flex items-stretch justify-between border-b border-[var(--solary-border)]">
          <div className="flex items-center gap-2.5 px-5 py-3.5">
            <SolaryReticleMark />
            <div>
              <span className="block text-sm font-bold tracking-[0.14em] uppercase">SOLARY</span>
              <span className="font-mono-num block text-[10px] text-[var(--solary-ink-3)] uppercase">
                MAINNET // FRA1
              </span>
            </div>
          </div>

          <div className="flex items-stretch">
            <button
              type="button"
              onClick={toggleLocale}
              aria-label={copy.nav.toggleLocaleAria}
              className="solary-press font-mono-num border-l border-[var(--solary-border)] px-3 text-[11px] font-bold text-[var(--solary-ink-2)] hover:bg-[var(--solary-soft)] hover:text-[var(--solary-ink)]"
            >
              {locale.toUpperCase()}
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={copy.nav.toggleThemeAria}
              className="solary-press flex w-10 items-center justify-center border-l border-[var(--solary-border)] text-[var(--solary-ink-2)] hover:bg-[var(--solary-soft)] hover:text-[var(--solary-ink)]"
            >
              {theme === "dark" ? (
                <Sun className="h-3.5 w-3.5 text-[var(--solary-accent)]" />
              ) : (
                <Moon className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-6 sm:p-7">
          <div className="font-mono-num inline-flex items-center gap-1.5 border border-[var(--solary-accent)] bg-[var(--solary-accent-soft)] px-2.5 py-0.5 text-[10px] font-bold tracking-[0.1em] text-[var(--solary-accent)] uppercase">
            <Lock className="h-3 w-3" />
            <span>{copy.unlock.privatePreview}</span>
          </div>

          <h1 className="mt-4 text-2xl font-bold tracking-tight">{copy.unlock.heading}</h1>
          <p className="mt-1.5 text-xs leading-relaxed text-[var(--solary-ink-2)]">
            {copy.unlock.subtitle}
          </p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label
                htmlFor="solary-access-code"
                className="font-tech-label block text-[var(--solary-ink-2)]"
              >
                {copy.unlock.codeLabel}
              </label>
              <input
                id="solary-access-code"
                type="password"
                autoComplete="current-password"
                autoFocus
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder={copy.unlock.codePlaceholder}
                className="font-mono-num mt-2 w-full border border-[var(--solary-border)] bg-[var(--solary-ground)] px-3.5 py-3 text-sm font-medium tracking-[0.08em] text-[var(--solary-ink)] outline-none placeholder:text-[var(--solary-ink-3)] focus:border-[var(--solary-accent)] focus:bg-[var(--solary-surface-elevated)]"
              />
            </div>

            {error && (
              <div
                role="alert"
                className="border-l-4 border-[var(--solary-red)] bg-[var(--solary-red-soft)] px-3.5 py-2.5 text-xs font-semibold text-[var(--solary-red)]"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="solary-press font-mono-num flex w-full items-center justify-center gap-2 bg-[var(--solary-accent)] px-4 py-3.5 text-xs font-bold tracking-[0.12em] text-[var(--solary-on-accent)] uppercase hover:opacity-90 disabled:opacity-50"
            >
              <span>{isSubmitting ? copy.unlock.verifying : copy.unlock.submitBtn}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        </div>

        {/* Footer note */}
        <div className="flex items-start gap-2.5 border-t border-[var(--solary-border)] bg-[var(--solary-ground)]/60 px-6 py-4 text-xs leading-relaxed text-[var(--solary-ink-2)]">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--solary-green)]" />
          <span>
            <strong className="font-semibold text-[var(--solary-ink)]">
              {copy.unlock.noWalletTitle}
            </strong>{" "}
            {copy.unlock.noWalletBody}
          </span>
        </div>
      </div>
    </main>
  );
}

/**
 * Invite-only Swiss Instrument unlock screen shown when `SOLARY_ACCESS_CODE` is enabled.
 */
export default function UnlockPage() {
  return (
    <Suspense
      fallback={
        <main className="font-mono-num flex min-h-dvh items-center justify-center bg-[var(--solary-ground)] text-xs uppercase tracking-[0.12em] text-[var(--solary-ink-3)]">
          INITIALIZING SOLARY...
        </main>
      }
    >
      <UnlockForm />
    </Suspense>
  );
}
