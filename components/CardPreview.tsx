"use client";

import Link from "next/link";
import type { CardApiCard } from "@enigmic-co/card-api-contracts";
import {
  CardArtworkImage,
  CardRulesText,
  cardRulesTextContextFromCard,
  useCardArtworks,
  useCardGenesys,
  useCardLegality,
} from "@enigmic-co/card-react";
import { cardFacts, label } from "@/lib/card-facts";
import { ArtworkViewer } from "./ArtworkViewer";

/**
 * What the card dialog on Browse shows. Loaded after the page through
 * lib/card-preview.ts: import it from there, or it's back in the first load.
 */
export function CardPreview({ card, href }: { card: CardApiCard; href: string }) {
  const { primaryArtwork, status } = useCardArtworks({ cardId: card.id });
  const { legality, status: banStatus } = useCardLegality({
    cardId: card.id,
    format: "tcg_advanced",
  });
  const { genesys, status: pointsStatus } = useCardGenesys({ cardId: card.id });
  const ban = legality?.status ?? card.banListStatus;
  const fallback = (state: string) =>
    state === "idle" || state === "loading" ? "Loading…" : "Unavailable";
  const { type, details, rating, stats } = cardFacts(card);
  const context = cardRulesTextContextFromCard(card);
  return (
    <div className="grid gap-5 p-5 sm:grid-cols-[34%_1fr]">
      <div className="mx-auto w-40 sm:w-full">
        {status === "loading" || status === "idle" ? (
          <div role="status" className="aspect-[5/7] rounded-lg bg-muted">
            <span className="sr-only">Loading artwork…</span>
          </div>
        ) : primaryArtwork ? (
          <ArtworkViewer
            key={primaryArtwork.id}
            artwork={primaryArtwork}
            name={card.name}
          >
            <CardArtworkImage artwork={primaryArtwork} alt={card.name} />
          </ArtworkViewer>
        ) : (
          <CardArtworkImage artwork={primaryArtwork} alt={card.name} />
        )}
      </div>
      <div className="min-w-0 space-y-4 text-sm">
        <div>
          <p className="font-semibold">
            {[
              type,
              rating,
              card.pendulumScale != null ? "Scale " + card.pendulumScale : null,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <p className="text-muted-foreground">{details}</p>
          {stats && <p className="mt-1 font-medium tabular-nums">{stats}</p>}
        </div>
        <div className="flex flex-wrap gap-2 text-xs" aria-live="polite">
          <span className="rounded-md bg-muted px-2 py-1.5">
            TCG Advanced · <strong>{ban ? label(ban) : fallback(banStatus)}</strong>
          </span>
          <span className="rounded-md bg-muted px-2 py-1.5">
            Genesys points · <strong>{genesys?.points ?? fallback(pointsStatus)}</strong>
          </span>
        </div>
        {card.pendulumText && (
          <section>
            <h3 className="mb-1 font-semibold">Pendulum effect</h3>
            <CardRulesText text={card.pendulumText} context={context} />
          </section>
        )}
        <section>
          <h3 className="mb-1 font-semibold">
            {card.pendulumText ? "Monster effect" : "Card text"}
          </h3>
          <CardRulesText text={card.rulesText} context={context} />
        </section>
        <Link
          href={href}
          className="inline-flex min-h-11 w-full items-center justify-center rounded-md bg-primary px-4 font-semibold text-primary-foreground hover:opacity-90"
        >
          View full card details
        </Link>
      </div>
    </div>
  );
}
