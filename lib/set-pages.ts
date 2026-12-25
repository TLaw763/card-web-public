import {
  KONAMI_PRODUCT_CATEGORY_LABELS,
  KonamiProductCategory,
  type CardApiCard,
  type CardApiPrinting,
} from "@enigmic-co/card-api-contracts";
import { cardSlug } from "./detail-url";

/**
 * Set ids are set codes ("LOB-EN", "26DE-ENC") or, for products without one,
 * a name slug ("yu-gi-oh-world-championship-2026"); card-api takes them as
 * they are, case included.
 */
const SET_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9-]{0,159}$/;

export function isSetId(value: string): boolean {
  return SET_ID_PATTERN.test(value);
}

/** `/sets/<id>/<slug>`; only the id is looked up. A slug id gets no second slug. */
export function setDetailPath(set: { id: string; name?: string }): string {
  const slug = set.name ? cardSlug(set.name) : "";
  return slug && slug !== set.id ? `/sets/${set.id}/${slug}` : `/sets/${set.id}`;
}

export function requestedSetPath(setId: string, slug: string[] | undefined): string {
  return slug && slug.length > 0 ? `/sets/${setId}/${slug.join("/")}` : `/sets/${setId}`;
}

export function setCategoryLabel(category: string | null | undefined): string | null {
  const parsed = KonamiProductCategory.safeParse(category);
  return parsed.success ? KONAMI_PRODUCT_CATEGORY_LABELS[parsed.data] : null;
}

export interface GalleryRow {
  printing: CardApiPrinting;
  card: CardApiCard;
}

/**
 * The set's printings in card-api's order (set number, region, rarity), each
 * with its card. A printing whose card didn't load is left out; `missing`
 * counts them so the page can say so.
 */
export function buildGallery(
  printings: readonly CardApiPrinting[],
  cards: ReadonlyMap<string, CardApiCard>,
): { rows: GalleryRow[]; missing: number } {
  const rows: GalleryRow[] = [];
  let missing = 0;
  for (const printing of printings) {
    const card = cards.get(printing.cardId);
    if (card) {
      rows.push({ printing, card });
    } else {
      missing += 1;
    }
  }
  return { rows, missing };
}

const REGION_LABELS: Record<string, string> = {
  north_america: "North America",
  europe: "Europe",
};

export function regionLabel(region: string): string {
  return REGION_LABELS[region] ?? region;
}

/** Show the region on each tile only when the set has printings from both. */
export function hasSeveralRegions(rows: readonly GalleryRow[]): boolean {
  return new Set(rows.map((row) => row.printing.region)).size > 1;
}

/** "LOB-EN001 · Ultra Rare", plus the region when the set has several. */
export function galleryCaption(row: GalleryRow, showRegion: boolean): string {
  return [
    row.printing.setCode,
    row.printing.rarity.name,
    showRegion ? regionLabel(row.printing.region) : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

/** A printing number: set prefix, dash, optional region letters, the number. */
const PRINTING_NUMBER_PATTERN = /^[A-Z0-9]+-[A-Z]{0,3}\d{2,4}[A-Z]?$/;

/**
 * card-react's `hrefForSetSearch` gets a set id from the set list ("LOB-EN",
 * "the-lost-art-promotion-9") and a printing number from the printings table
 * ("LOB-EN001"). Set ids open the set page; printing numbers keep going to
 * Browse filtered by them.
 */
export function hrefForSetCode(
  code: string,
  browseHref: (code: string) => string,
): string {
  const trimmed = code.trim();
  if (PRINTING_NUMBER_PATTERN.test(trimmed) || !isSetId(trimmed)) {
    return browseHref(trimmed);
  }
  return `/sets/${trimmed}`;
}
