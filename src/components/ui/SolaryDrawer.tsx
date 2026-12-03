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
  // POURQUOI: sans Drawer.Trigger, Radix ne sait pas à qui rendre le focus ; on mémorise
  // l'élément actif avant que le focus n'entre dans le tiroir et on le lui rend à la fermeture.
  useLayoutEffect(() => {
    if (!open) return;
    const trigger = document.activeElement as HTMLElement | null;
    return () => trigger?.focus();
  }, [open]);

  if (!open) return null;

  // POURQUOI: Vaul s'appuie sur `window.matchMedia` dans ses hooks de scroll/viewport ;
  // un fallback accessible préserve 100% des tests RTL sous jsdom sans polyfill global.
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
        {/* POURQUOI: Drawer.Content occupe un conteneur flex transparent (`pointer-events-none`)
            pour que le translate3d natif de Vaul n'entre jamais en conflit avec le centrage desktop. */}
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
