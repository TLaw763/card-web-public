"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import type { CardApiCard } from "@enigmic-co/card-api-contracts";
import {
  CardArtworkImage,
  CardRulesText,
  cardRulesTextContextFromCard,
  getBanStatusClass,
  useCardArtworks,
  useCardGenesys,
  useCardLegality,
  useCardToolkit,
} from "@enigmic-co/card-react";
import { ArtworkViewer } from "./ArtworkViewer";
import { CardDialog, dialogOrigin, type DialogOrigin } from "./CardDialog";

function label(text: string) {
  return text
    .replaceAll("_", " ")
    .toLowerCase()
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function cardFacts(card: CardApiCard) {
  const monster = card.cardType === "monster";
  const type = label(card.cardType);
  const traits = monster
    ? [card.attribute, card.race, card.frameType, ...(card.typeLine ?? [])]
    : [card.spellTrapSubtype];
  const details = [
    ...new Set(traits.filter((item): item is string => !!item).map(label)),
  ].filter((item) => item !== type);
  const rating =
    card.linkRating != null
      ? "Link " + card.linkRating
      : card.rank != null
        ? "Rank " + card.rank
        : card.level != null
          ? "Level " + card.level
          : null;
  const stats = monster
    ? [
        "ATK " + (card.atk ?? "?"),
        card.linkRating == null ? "DEF " + (card.def ?? "?") : null,
      ]
        .filter(Boolean)
        .join(" / ")
    : null;
  return { type, details: details.join(" · "), rating, stats };
}

function Preview({
  origin,
  card,
  href,
  onDismiss,
}: {
  card: CardApiCard;
  origin: DialogOrigin;
  href: string;
  onDismiss: () => void;
}) {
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
    <CardDialog origin={origin} title={card.name} onDismiss={onDismiss}>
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
              Genesys points ·{" "}
              <strong>{genesys?.points ?? fallback(pointsStatus)}</strong>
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
    </CardDialog>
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
        <Preview
          origin={origin}
          card={card}
          href={href}
          onDismiss={() => setOrigin(null)}
        />
      )}
    </>
  );
}
