import type {
  CardApiCard,
  CardApiCardHitBy,
  CardApiEffectVerb,
  CardApiHitByEffect,
} from "@enigmic-co/card-api-contracts";
import { cardDetailPath } from "./detail-url";

/**
 * "Can be hit by" (D-087): the hand traps that can hit a card's effects, read
 * from card-api `GET /v1/cards/{id}/hit-by` (E4). Guides from card text, not
 * official rulings (D-084).
 */

export interface HitByEffectLine {
  /** "Effect (1)" or "Pendulum Effect (1)": the effect's place in the printed text. */
  label: string;
  text: string;
  /** "Ash Blossom & Joyous Spring negates the activation." */
  outcome: string;
  /** card-api's note when the text can't settle it ("only if that option is chosen"). */
  checkRuling: string | null;
}

export interface HitByTile {
  id: string;
  name: string;
  href: string;
  /** Thumbnail URL as card-api gave it; null when the card lookup failed. */
  thumbnailUrl: string | null;
  effects: HitByEffectLine[];
  /** True when any of its hits says "check the ruling". */
  checkRuling: boolean;
}

/** What the section renders; `undefined` from the loader hides the section. */
export interface HitBySection {
  /** By hand-trap name (card-api's order). Empty: nothing hits the card. */
  tiles: HitByTile[];
}

/** What the hand trap does, as a verb phrase after its name. */
const OUTCOME_PHRASES: Partial<Record<CardApiEffectVerb, string>> = {
  negate_activation: "negates the activation",
  negate_effect: "negates the effect",
  destroy: "destroys the card",
  banish: "banishes the card",
  send_to_gy: "sends the card to the GY",
  return_to_hand: "returns the card to the hand",
  return_to_deck: "shuffles the card into the Deck",
  shuffle: "shuffles the card into the Deck",
  draw: "lets you draw",
  special_summon: "Special Summons in response",
  change_position: "changes the card's battle position",
  take_control: "takes control of the card",
  inflict_damage: "inflicts damage",
  discard: "makes a player discard",
  cannot: "stops it",
};

export function outcomeSentence(handTrapName: string, result: CardApiEffectVerb): string {
  const phrase = OUTCOME_PHRASES[result] ?? "can respond to it";
  return `${handTrapName} ${phrase}.`;
}

export function effectLabel(
  effect: Pick<CardApiHitByEffect, "side" | "blockIndex">,
): string {
  return effect.side === "pendulum"
    ? `Pendulum Effect (${effect.blockIndex})`
    : `Effect (${effect.blockIndex})`;
}

/**
 * The grid's tiles: card-api's hit-by list joined with the hand traps' card
 * records (thumbnail, short id for the link). A hand trap whose card didn't
 * load still gets a tile, linked by uuid (the card page redirects).
 */
export function buildHitByTiles(
  hitBy: CardApiCardHitBy,
  cards: ReadonlyMap<string, CardApiCard>,
): HitByTile[] {
  return hitBy.handTraps.map(({ handTrap, effects }) => {
    const card = cards.get(handTrap.id);
    const name = handTrap.name;
    return {
      id: handTrap.id,
      name,
      href: cardDetailPath(
        card ? { id: card.id, name, shortId: card.shortId } : handTrap.id,
      ),
      thumbnailUrl: card?.thumbnailUrl ?? null,
      effects: effects.map((effect) => ({
        label: effectLabel(effect),
        text: plainEffectText(effect.text),
        outcome: outcomeSentence(name, effect.result),
        checkRuling: effect.checkRuling,
      })),
      checkRuling: effects.some((effect) => effect.checkRuling !== null),
    };
  });
}

/** Card text carries `<br>` line breaks (see card-rules-text); a one-line summary wants spaces. */
export function plainEffectText(text: string): string {
  return text
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Splits ids into batches card-api's `?ids=` accepts (cap 50, D-032). */
export function chunkIds(ids: readonly string[], size = 50): string[][] {
  const chunks: string[][] = [];
  for (let start = 0; start < ids.length; start += size) {
    chunks.push(ids.slice(start, start + size));
  }
  return chunks;
}

export interface PopoverPosition {
  top: number;
  left: number;
}

const VIEWPORT_MARGIN_PX = 16;

/**
 * Where the details popover goes, in viewport pixels (`position: fixed`):
 * under the tile, or above it when there's no room below; left-aligned with
 * the tile, moved left when it would run off the right edge.
 */
export function popoverPosition(
  tile: { top: number; bottom: number; left: number },
  popoverHeight: number,
  viewport: { width: number; height: number },
  popoverWidth = 288,
): PopoverPosition {
  const width = Math.min(popoverWidth, viewport.width - 2 * VIEWPORT_MARGIN_PX);
  const left = Math.max(
    VIEWPORT_MARGIN_PX,
    Math.min(tile.left, viewport.width - VIEWPORT_MARGIN_PX - width),
  );
  const fitsBelow = tile.bottom + popoverHeight <= viewport.height - VIEWPORT_MARGIN_PX;
  const fitsAbove = tile.top - popoverHeight >= VIEWPORT_MARGIN_PX;
  const top = !fitsBelow && fitsAbove ? tile.top - popoverHeight : tile.bottom;
  return { top, left };
}
