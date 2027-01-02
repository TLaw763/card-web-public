import type { CardApiCard } from "@enigmic-co/card-api-contracts";

export function label(text: string) {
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
