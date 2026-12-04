"use client";

import { ArrowRight, Lock, Moon, ShieldCheck, Sun } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";

import { sanitizeReturnPath } from "@/lib/accessGate";
import { getCopy } from "@/lib/i18n";
import { useWorkspaceStore } from "@/stores/workspaceStore";

function SolarySquircleLogo() {
  return (
    <span className="flex h-9 w-9 items-center justify-center rounded-[11px] bg-[#0F172A] shadow-xs">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle cx="12" cy="12" r="8.2" stroke="#60A5FA" strokeOpacity="0.4" strokeWidth="1.6" />
        <circle cx="12" cy="12" r="4.4" fill="#3B82F6" />
        <path d="M17.5 6.5L19.5 4.5" stroke="#93C5FD" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    </span>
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
        setError(payload.error ?? copy.unlock.invalidCode);
        return;
      }

      const target = sanitizeReturnPath(searchParams.get("next"));
      router.replace(target);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : copy.unlock.networkError);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-[var(--solary-ground)] px-4 py-10 text-[var(--solary-ink)]">
      <div className="solary-bento w-full max-w-md overflow-hidden">
        {/* Top Bar */}
        <div className="flex items-center justify-between border-b border-[var(--solary-divider)] px-6 py-4">
          <div className="flex items-center gap-2.5">
            <SolarySquircleLogo />
            <div>
              <span className="block text-[15px] font-bold tracking-tight">Solary</span>
              <span className="block text-[11px] text-[var(--solary-ink-3)]">
                {copy.unlock.brandTagline}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={toggleLocale}
              aria-label={copy.nav.toggleLocaleAria}
              className="solary-press flex h-8 items-center rounded-full bg-[var(--solary-soft)] px-2.5 text-xs font-semibold text-[var(--solary-ink-2)] hover:text-[var(--solary-ink)]"
            >
              {locale.toUpperCase()}
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={copy.nav.toggleThemeAria}
              className="solary-press flex h-8 w-8 items-center justify-center rounded-full bg-[var(--solary-soft)] text-[var(--solary-ink-2)] hover:text-[var(--solary-ink)]"
            >
              {theme === "dark" ? (
                <Sun className="h-3.5 w-3.5 text-[var(--solary-accent-vivid)]" />
              ) : (
                <Moon className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-6 sm:p-7">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[var(--solary-accent-soft)] px-3 py-1 text-xs font-semibold text-[var(--solary-accent)]">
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
                className="block text-xs font-semibold text-[var(--solary-ink-2)]"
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
                className="font-code mt-2 w-full rounded-2xl border border-[var(--solary-border)] bg-[var(--solary-ground)] px-4 py-3 text-sm font-medium text-[var(--solary-ink)] outline-none placeholder:text-[var(--solary-ink-3)] focus:border-[var(--solary-accent)] focus:bg-[var(--solary-surface)]"
              />
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-xl bg-[var(--solary-red-soft)] px-3.5 py-2.5 text-xs font-semibold text-[var(--solary-red)]"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="solary-press flex w-full items-center justify-center gap-2 rounded-full bg-[var(--solary-ink)] px-5 py-3.5 text-xs font-semibold text-[var(--solary-on-ink)] hover:opacity-90 disabled:opacity-50"
            >
              <span>{isSubmitting ? copy.unlock.verifying : copy.unlock.submitBtn}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        </div>

        {/* Footer note */}
        <div className="flex items-start gap-2.5 border-t border-[var(--solary-divider)] bg-[var(--solary-ground)]/60 px-6 py-4 text-xs leading-relaxed text-[var(--solary-ink-2)]">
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
 * Invite-only Neo-Bank unlock screen shown when `SOLARY_ACCESS_CODE` is enabled.
 */
export default function UnlockPage() {
  const locale = useWorkspaceStore((s) => s.locale);
  return (
    <Suspense
      fallback={
        <main className="flex min-h-dvh items-center justify-center bg-[var(--solary-ground)] text-xs font-medium text-[var(--solary-ink-3)]">
          {getCopy(locale).unlock.loading}
        </main>
      }
    >
      <UnlockForm />
    </Suspense>
  );
}
