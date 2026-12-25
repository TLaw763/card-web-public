"use client";

import { useLayoutEffect, useRef, type MouseEvent, type ReactNode } from "react";
import { X } from "lucide-react";

export type DialogOrigin = { x: number; y: number };

export function dialogOrigin(event: MouseEvent<HTMLElement>): DialogOrigin {
  if (event.detail > 0) return { x: event.clientX, y: event.clientY };
  const rect = event.currentTarget.getBoundingClientRect();
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
}

export function CardDialog({
  title,
  origin,
  children,
  onDismiss,
  large = false,
}: {
  title: string;
  origin: DialogOrigin;
  children: ReactNode;
  onDismiss: () => void;
  large?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    // Measure at full size before the opening transform takes effect.
    const rect = dialog.getBoundingClientRect();
    dialog.style.transformOrigin = `${origin.x - rect.left}px ${origin.y - rect.top}px`;
    dialog.classList.add("card-dialog-enter");
    return () => {
      dialog.classList.remove("card-dialog-enter");
      dialog.close();
    };
  }, [origin]);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(event) => {
        // React passes a nested dialog's cancel up to this one: Escape on the
        // enlarged picture must not close the preview behind it.
        if (event.target === event.currentTarget) onDismiss();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onDismiss();
      }}
      className={`card-dialog m-auto max-h-[92dvh] max-w-[94vw] rounded-xl border border-border bg-card text-card-foreground shadow-2xl backdrop:bg-overlay ${large ? "w-5xl" : "w-3xl"}`}
    >
      <div>
        <header className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-border bg-card px-5 py-3">
          <h2 className="text-lg font-semibold leading-tight">{title}</h2>
          <button
            type="button"
            aria-label="Close"
            onClick={onDismiss}
            className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full hover:bg-muted"
          >
            <X size={20} />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}
