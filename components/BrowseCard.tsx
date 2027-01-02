"use client";

import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import type { CardApiCard } from "@enigmic-co/card-api-contracts";
import { getBanStatusClass, useCardToolkit } from "@enigmic-co/card-react";
import { cardFacts, label } from "@/lib/card-facts";
import { cardPreview } from "@/lib/card-preview";
import { CardDialog, dialogOrigin, type DialogOrigin } from "./CardDialog";

/** For a focused part that goes away: keeps the keyboard in the dialog, on Close. */
function focusClose(part: Element) {
  part.closest("dialog")?.querySelector("button")?.focus();
}

/**
 * The dialog itself is in the page, so a click always opens it at once. What it
 * shows loads after the page (BrowseExplorer), or here when that isn't done yet.
 */
function LatePreview({ card, href }: { card: CardApiCard; href: string }) {
  const [preview, setPreview] = useState(cardPreview.loaded);
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);
  const placeholder = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (preview) return;
    let current = true;
    cardPreview.load().then(
      (module) => {
        if (!current) return;
        const part = placeholder.current;
        if (part?.contains(document.activeElement)) focusClose(part);
        setPreview(module);
      },
      () => current && setFailed(true),
    );
    return () => {
      current = false;
    };
  }, [preview, attempt]);

  if (preview) return <preview.CardPreview card={card} href={href} />;

  const retry = (event: MouseEvent<HTMLButtonElement>) => {
    focusClose(event.currentTarget);
    setFailed(false);
    setAttempt(attempt + 1);
  };
  return (
    <div ref={placeholder} className="grid gap-5 p-5 sm:grid-cols-[34%_1fr]">
      <div className="mx-auto w-40 sm:w-full">
        <div className="aspect-[5/7] rounded-lg bg-muted" />
      </div>
      <div className="min-w-0 space-y-4 text-sm">
        {failed ? (
          <>
            <p role="alert">This preview didn’t load. Check your connection.</p>
            <button
              type="button"
              onClick={retry}
              className="inline-flex min-h-11 w-full cursor-pointer items-center justify-center rounded-md border border-border px-4 font-semibold hover:bg-muted"
            >
              Try again
            </button>
          </>
        ) : (
          <p role="status" className="text-muted-foreground">
            Loading card…
          </p>
        )}
        {/* A plain link: it also works when this page's own files are gone. */}
        <a
          href={href}
          className="inline-flex min-h-11 w-full items-center justify-center rounded-md bg-primary px-4 font-semibold text-primary-foreground hover:opacity-90"
        >
          View full card details
        </a>
      </div>
    </div>
  );
}

export function BrowseCard({ card, image }: { card: CardApiCard; image: ReactNode }) {
  const [origin, setOrigin] = useState<DialogOrigin | null>(null);
  const { navigation } = useCardToolkit();
  const href = navigation.hrefForCard(card.id, card);
  const { type, details, rating, stats } = cardFacts(card);
  return (
    <>
      <a
        className="enigmic-card-tile enigmic-card-tile-link browse-card"
        href={href}
        aria-haspopup="dialog"
        onClick={(event) => {
          if (
            event.defaultPrevented ||
            event.button !== 0 ||
            event.ctrlKey ||
            event.metaKey ||
            event.altKey ||
            event.shiftKey
          )
            return;
          event.preventDefault();
          setOrigin(dialogOrigin(event));
        }}
      >
        <div className="enigmic-card-tile-media">
          {image}
          {card.banListStatus && (
            <span
              className={
                "enigmic-domain-badge enigmic-card-tile-ban " +
                getBanStatusClass(card.banListStatus)
              }
            >
              {label(card.banListStatus)}
            </span>
          )}
        </div>
        <div className="enigmic-card-tile-body">
          <h3 className="enigmic-card-tile-title">{card.name}</h3>
          <div className="mt-1 space-y-1 text-xs leading-snug">
            <p className="font-medium">{[type, rating].filter(Boolean).join(" · ")}</p>
            {details && <p className="text-muted-foreground">{details}</p>}
            {stats && <p className="tabular-nums">{stats}</p>}
          </div>
        </div>
      </a>
      {origin && (
        <CardDialog origin={origin} title={card.name} onDismiss={() => setOrigin(null)}>
          <LatePreview card={card} href={href} />
        </CardDialog>
      )}
    </>
  );
}
