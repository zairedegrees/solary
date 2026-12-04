"use client";

import { useLayoutEffect } from "react";
import { Drawer } from "vaul";

interface SolaryDrawerProps {
  /** Controls visibility of the drawer/modal. */
  open: boolean;
  /** Invoked when the user dismisses via swipe, backdrop click, or Escape. */
  onClose: () => void;
  /** Accessible dialog title (rendered sr-only to satisfy Radix Dialog a11y). */
  title: string;
  /** Accessible dialog description (rendered sr-only). */
  description: string;
  /** Desktop max-width utility class (defaults to `md:max-w-lg`). */
  maxWidthClass?: string;
  children: React.ReactNode;
}

/**
 * Tactile iOS bottom-sheet drawer on mobile (`< 768px`, swipe-to-dismiss via Vaul) and
 * sleek centered Neo-Bank modal on tablet/desktop (`>= 768px`).
 * Passes `noBodyStyles` so Vaul never mutates or locks `document.body` scroll geometry.
 */
export function SolaryDrawer({
  open,
  onClose,
  title,
  description,
  maxWidthClass = "md:max-w-lg",
  children,
}: SolaryDrawerProps) {
  // WHY: without Drawer.Trigger, Radix doesn't know who to give focus back to; we remember
  // the active element before focus enters the drawer and give it back on close.
  useLayoutEffect(() => {
    if (!open) return;
    const trigger = document.activeElement as HTMLElement | null;
    return () => trigger?.focus();
  }, [open]);

  if (!open) return null;

  // WHY: Vaul relies on `window.matchMedia` in its scroll/viewport hooks;
  // an accessible fallback keeps 100% of the RTL tests passing under jsdom without a global
  // polyfill.
  const canUseVaul = typeof window !== "undefined" && typeof window.matchMedia === "function";

  if (!canUseVaul) {
    return (
      <div
        className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 backdrop-blur-xs md:items-center md:p-4"
        onClick={onClose}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-label={title}
          onClick={(e) => e.stopPropagation()}
          className={`max-h-[85dvh] w-full overflow-y-auto rounded-t-[26px] border border-[var(--solary-border)] bg-[var(--solary-surface)] pb-[env(safe-area-inset-bottom)] text-[var(--solary-ink)] shadow-2xl md:max-h-[88dvh] md:rounded-[24px] md:pb-0 ${maxWidthClass}`}
        >
          {children}
        </div>
      </div>
    );
  }

  return (
    <Drawer.Root
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
      dismissible
      noBodyStyles
      repositionInputs={false}
      autoFocus
    >
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs" />
        {/* WHY: Drawer.Content takes up a transparent flex container (`pointer-events-none`)
            so that Vaul's native translate3d never conflicts with desktop centering. */}
        <Drawer.Content
          aria-label={title}
          aria-modal="true"
          className="pointer-events-none fixed inset-0 z-50 flex items-end justify-center outline-none md:items-center md:p-4"
        >
          <div
            className={`pointer-events-auto max-h-[85dvh] w-full overflow-y-auto rounded-t-[26px] border border-[var(--solary-border)] bg-[var(--solary-surface)] pb-[env(safe-area-inset-bottom)] text-[var(--solary-ink)] shadow-2xl md:max-h-[88dvh] md:rounded-[24px] md:pb-0 ${maxWidthClass}`}
          >
            <Drawer.Title className="sr-only">{title}</Drawer.Title>
            <Drawer.Description className="sr-only">{description}</Drawer.Description>
            <div className="flex justify-center pt-3 pb-1 md:hidden">
              <Drawer.Handle className="h-1.5 w-11 rounded-full bg-[var(--solary-border)]" />
            </div>
            {children}
          </div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
