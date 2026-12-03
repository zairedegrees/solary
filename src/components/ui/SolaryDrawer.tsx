"use client";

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
  /** Desktop max-width utility class (defaults to `lg:max-w-lg`). */
  maxWidthClass?: string;
  children: React.ReactNode;
}

/**
 * Tactile bottom-sheet drawer on mobile (native iOS swipe-to-dismiss via Vaul) and
 * crisp 1px architectural centered modal on desktop. Falls back gracefully in jsdom
 * where `window.matchMedia` is unavailable.
 */
export function SolaryDrawer({
  open,
  onClose,
  title,
  description,
  maxWidthClass = "lg:max-w-lg",
  children,
}: SolaryDrawerProps) {
  if (!open) return null;

  // POURQUOI: Vaul s'appuie sur `window.matchMedia` dans ses hooks de scroll/viewport ;
  // un fallback accessible préserve 100% des tests RTL sous jsdom sans polyfill global.
  const canUseVaul = typeof window !== "undefined" && typeof window.matchMedia === "function";

  if (!canUseVaul) {
    return (
      <div
        className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-[2px] lg:items-center lg:p-4"
        onClick={onClose}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-label={title}
          onClick={(e) => e.stopPropagation()}
          className={`max-h-[90vh] w-full overflow-y-auto border-t border-[var(--solary-border)] bg-[var(--solary-surface)] text-[var(--solary-ink)] lg:border ${maxWidthClass}`}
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
      repositionInputs={false}
    >
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px]" />
        {/* POURQUOI: Drawer.Content occupe un conteneur flex transparent (`pointer-events-none`)
            pour que le translate3d natif de Vaul n'entre jamais en conflit avec le centrage desktop. */}
        <Drawer.Content
          aria-label={title}
          className="pointer-events-none fixed inset-0 z-50 flex items-end justify-center outline-none lg:items-center lg:p-4"
        >
          <div
            className={`pointer-events-auto max-h-[90vh] w-full overflow-y-auto border-t border-[var(--solary-border)] bg-[var(--solary-surface)] text-[var(--solary-ink)] lg:border ${maxWidthClass}`}
          >
            <Drawer.Title className="sr-only">{title}</Drawer.Title>
            <Drawer.Description className="sr-only">{description}</Drawer.Description>
            <div className="flex justify-center pt-2.5 pb-1 lg:hidden">
              <Drawer.Handle className="h-1 w-10 rounded-full bg-[var(--solary-border)]" />
            </div>
            {children}
          </div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
