import { cache } from "react";
import type {
  CardDetailArchetype,
  CardExplorerInitialData,
  SetBrowseInitialData,
} from "@enigmic-co/card-react";
import { CardApi, isCardApiError } from "@enigmic-co/card-sdk";
import {
  hasSearchableState,
  mapSearchStateToSdkParams,
  normalizeCardSearchState,
  type CardSearchState,
} from "@enigmic-co/card-search-core";
import type {
  CardApiArchetype,
  CardApiArtwork,
  CardApiCard,
  CardApiPrinting,
  CardApiSet,
  CardApiSetCategory,
} from "@enigmic-co/card-api-contracts";
import { loadCardWebEnv } from "./env";
import { hasReferences, type ReferencesSection } from "./card-references";
import { buildHitByTiles, chunkIds, type HitBySection } from "./hit-by";
import { buildGallery, isSetId, type GalleryRow } from "./set-pages";
import {
  HISTORY_FORMATS,
  historyHasChanges,
  historySection,
  type HistoryFormatSection,
} from "./legality-history";
import { archetypeDetailPath, isArchetypeId } from "./archetypes";

/**
 * Server-side catalog reads for rendered pages. Responses go into Next's data
 * cache under one tag: `POST /api/revalidate` drops it after a catalog publish,
 * and the time limit is the fallback if that call never comes.
 */
export const CATALOG_CACHE_TAG = "catalog";
export const CATALOG_REVALIDATE_SECONDS = 3600;

const CARD_UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Short public card id (D-067); same shape as card-api-contracts `CardShortId`. */
const CARD_SHORT_ID_PATTERN = /^[a-hjkmnp-tv-z][0-9a-hjkmnp-tv-z]{5}$/;
const PAGE_LIMIT = 100;
const MAX_PRINTING_PAGES = 10;

/** A card page id: the uuid (old links) or the short id (D-067). */
export function isCardId(value: string): boolean {
  return CARD_UUID_PATTERN.test(value) || CARD_SHORT_ID_PATTERN.test(value);
}

const SITEMAP_REVALIDATE_SECONDS = 86400;

/** card-sdk asks for `no-store`; pages want the data cache instead. */
function cachedFetch(revalidate: number): typeof fetch {
  return (input, init) => {
    const { cache: _noStore, ...rest } = init ?? {};
    return fetch(input, {
      ...rest,
      next: { revalidate, tags: [CATALOG_CACHE_TAG] },
    });
  };
}

function createCachedServerClient(revalidate = CATALOG_REVALIDATE_SECONDS): CardApi {
  const env = loadCardWebEnv();
  return new CardApi({
    baseUrl: env.cardApiOrigin,
    apiKey: env.serviceToken ?? undefined,
    fetch: cachedFetch(revalidate),
  });
}

export interface CardPageData {
  card: CardApiCard;
  /** Missing when the request failed; the page then loads them in the browser. */
  artworks?: CardApiArtwork[];
  printings?: CardApiPrinting[];
  /** Names for `card.archetypeIds`; missing when the archetype list didn't load. */
  archetypes?: CardDetailArchetype[];
  /** "Can be hit by" (D-087); missing when hit-by didn't load, which hides the section. */
  hitBy?: HitBySection;
  /** What the card's text names and who names it (A2); missing hides the section. */
  references?: ReferencesSection;
  /** Ban list history per format (A1), formats that loaded; missing hides the section. */
  legalityHistory?: HistoryFormatSection[];
}

/** ~640 archetypes on 2026-12-05; the cap only stops a runaway loop. */
const MAX_ARCHETYPE_PAGES = 20;

/**
 * Every archetype, by name. One list serves the /archetypes index and the
 * names on card pages; ~7 requests, kept in the data cache with the rest of
 * the catalog (dropped on publish, like every other catalog read).
 */
export const loadAllArchetypes = cache(async (): Promise<CardApiArchetype[]> => {
  const client = createCachedServerClient();
  const archetypes: CardApiArchetype[] = [];
  let after: string | undefined;
  for (let page = 0; page < MAX_ARCHETYPE_PAGES; page += 1) {
    const response = await client.listArchetypes({ limit: PAGE_LIMIT, after });
    archetypes.push(...response.data);
    const next = response.meta.page?.nextCursor ?? undefined;
    if (!next || !response.meta.page?.hasMore) {
      break;
    }
    after = next;
  }
  return archetypes;
});

async function loadArchetypeNames(): Promise<Map<string, string>> {
  const archetypes = await loadAllArchetypes();
  return new Map(archetypes.map((archetype) => [archetype.id, archetype.name]));
}

/** The card's archetypes with a link to each one's page; unknown ids are left out. */
export async function resolveCardArchetypes(
  archetypeIds: readonly string[],
  loadNames: () => Promise<Map<string, string>> = loadArchetypeNames,
): Promise<CardDetailArchetype[]> {
  if (archetypeIds.length === 0) {
    return [];
  }
  const names = await loadNames();
  return archetypeIds.flatMap((id) => {
    const name = names.get(id);
    return name ? [{ id, name, href: archetypeDetailPath({ id, name }) }] : [];
  });
}

/** Members listed on an archetype page; the biggest archetypes have ~250 cards. */
const MAX_ARCHETYPE_MEMBER_PAGES = 5;

export interface ArchetypePageData {
  archetype: CardApiArchetype;
  /** Members in card-api's search order; missing when the search failed. */
  cards?: CardApiCard[];
  /** More members than the page lists (over the page cap). */
  truncated: boolean;
}

/**
 * An archetype and its member cards. `null` means no such archetype. With
 * `inName`, only cards that carry the archetype in their own name (A0).
 */
export const loadArchetypePageData = cache(
  async (archetypeId: string, inName: boolean): Promise<ArchetypePageData | null> => {
    if (!isArchetypeId(archetypeId)) {
      return null;
    }
    const client = createCachedServerClient();
    let archetype: CardApiArchetype;
    try {
      const response = await client.getArchetype(archetypeId);
      if (!response.document) {
        return null;
      }
      archetype = response.document.data;
    } catch (error) {
      if (isCardApiError(error) && error.status === 404) {
        return null;
      }
      throw error;
    }

    try {
      const { cards, truncated } = await loadArchetypeMembers(
        client,
        archetype.name,
        inName,
      );
      return { archetype, cards, truncated };
    } catch (error) {
      console.warn("archetype members failed; the page shows a search link", error);
      return { archetype, truncated: false };
    }
  },
);

export async function loadArchetypeMembers(
  client: Pick<CardApi, "searchCardsPage">,
  name: string,
  inName: boolean,
  maxPages = MAX_ARCHETYPE_MEMBER_PAGES,
): Promise<{ cards: CardApiCard[]; truncated: boolean }> {
  const cards: CardApiCard[] = [];
  let after: string | undefined;
  for (let page = 0; page < maxPages; page += 1) {
    const response = await client.searchCardsPage({
      archetypes: [name],
      ...(inName ? { archetypeInName: true } : {}),
      limit: PAGE_LIMIT,
      after,
    });
    cards.push(...response.items);
    if (!response.hasMore || !response.nextCursor) {
      return { cards, truncated: false };
    }
    after = response.nextCursor;
  }
  return { cards, truncated: true };
}

/**
 * Everything the card page renders on the server. `null` means no such card.
 * Wrapped in `cache` so metadata and the page share one set of requests.
 */
export const loadCardPageData = cache(
  async (cardId: string): Promise<CardPageData | null> => {
    if (!isCardId(cardId)) {
      return null;
    }

    const client = createCachedServerClient();
    let card: CardApiCard;
    try {
      const response = await client.getCard(cardId);
      if (!response.document) {
        return null;
      }
      card = response.document.data;
    } catch (error) {
      if (isCardApiError(error) && error.status === 404) {
        return null;
      }
      throw error;
    }

    // By uuid: the page may have been asked for by short id.
    const [artworks, printings, archetypes, hitBy, references, legalityHistory] =
      await Promise.allSettled([
        client.listCardArtworks(card.id, { limit: PAGE_LIMIT }),
        loadPrintings(client, card.id),
        resolveCardArchetypes(card.archetypeIds ?? []),
        loadCardHitBy(client, card.id),
        loadCardReferences(client, card.id),
        loadLegalityHistory(client, card.id),
      ]);

    return {
      card,
      artworks: artworks.status === "fulfilled" ? artworks.value.data : undefined,
      printings: printings.status === "fulfilled" ? printings.value : undefined,
      archetypes: archetypes.status === "fulfilled" ? archetypes.value : undefined,
      hitBy: hitBy.status === "fulfilled" ? hitBy.value : undefined,
      references: references.status === "fulfilled" ? references.value : undefined,
      legalityHistory:
        legalityHistory.status === "fulfilled" ? legalityHistory.value : undefined,
    };
  },
);

/**
 * The hand traps that can hit the card (card-api E4, D-087), with their card
 * records for thumbnails and links. `undefined` when hit-by fails, including a
 * 404 from a card-api that doesn't serve the route yet: the page then shows no
 * section rather than a wrong "nothing hits this". A failed card batch only
 * costs the thumbnails.
 */
export async function loadCardHitBy(
  client: Pick<CardApi, "getCardHitBy" | "getCardsByIds">,
  cardId: string,
): Promise<HitBySection | undefined> {
  let hitBy;
  try {
    const response = await client.getCardHitBy(cardId);
    if (!response.document) {
      return undefined;
    }
    hitBy = response.document.data;
  } catch (error) {
    if (!(isCardApiError(error) && error.status === 404)) {
      console.warn("card hit-by failed; the section is left out", error);
    }
    return undefined;
  }

  const ids = hitBy.handTraps.map(({ handTrap }) => handTrap.id);
  const batches = await Promise.allSettled(
    chunkIds(ids).map((chunk) => client.getCardsByIds(chunk)),
  );
  const cards = new Map<string, CardApiCard>();
  for (const batch of batches) {
    if (batch.status === "fulfilled") {
      for (const card of batch.value.data) {
        cards.set(card.id, card);
      }
    }
  }
  return { tiles: buildHitByTiles(hitBy, cards) };
}

/**
 * What the card's text names and who names it (card-api A2). `undefined` on
 * any failure, including the 404 of a card-api that doesn't serve the route
 * yet, so the page leaves the section out. An empty answer is left out too.
 */
export async function loadCardReferences(
  client: Pick<CardApi, "getCardReferences">,
  cardId: string,
): Promise<ReferencesSection | undefined> {
  try {
    const response = await client.getCardReferences(cardId);
    const references = response.document?.data;
    return references && hasReferences(references) ? references : undefined;
  } catch (error) {
    if (!(isCardApiError(error) && error.status === 404)) {
      console.warn("card references failed; the section is left out", error);
    }
    return undefined;
  }
}

/**
 * Ban list history in each format (card-api A1). A format that fails is left
 * out; `undefined` when none loaded (a card-api without the route answers 404)
 * or no format ever changed, so the page leaves the section out.
 */
export async function loadLegalityHistory(
  client: Pick<CardApi, "getCardLegalityHistory">,
  cardId: string,
): Promise<HistoryFormatSection[] | undefined> {
  const results = await Promise.allSettled(
    HISTORY_FORMATS.map(({ format }) =>
      client.getCardLegalityHistory(cardId, { format }),
    ),
  );
  const sections: HistoryFormatSection[] = [];
  results.forEach((result, index) => {
    if (result.status === "rejected") {
      const error = result.reason;
      if (!(isCardApiError(error) && error.status === 404)) {
        console.warn("legality history failed; that format is left out", error);
      }
      return;
    }
    const section = historySection(
      HISTORY_FORMATS[index]!.format,
      result.value.document?.data,
    );
    if (section) {
      sections.push(section);
    }
  });
  return historyHasChanges(sections) ? sections : undefined;
}

async function loadPrintings(
  client: CardApi,
  cardId: string,
): Promise<CardApiPrinting[] | undefined> {
  const printings: CardApiPrinting[] = [];
  let after: string | undefined;

  for (let page = 0; page < MAX_PRINTING_PAGES; page += 1) {
    const response = await client.listCardPrintings(cardId, {
      limit: PAGE_LIMIT,
      after,
    });
    printings.push(...response.data);

    const next = response.meta.page?.nextCursor;
    if (!response.meta.page?.hasMore || !next) {
      return printings;
    }
    after = next;
  }

  // Unusually many printings: let the browser load the full list.
  return undefined;
}

/**
 * First page of /browse for `state`, fetched the way `useCardExplorer` does
 * (search when there's a query or filter, otherwise the latest cards), so the
 * client can use it as is. `undefined` on failure: the browser then loads it.
 */
export async function loadBrowseFirstPage(
  state: CardSearchState,
): Promise<CardExplorerInitialData | undefined> {
  const client = createCachedServerClient();
  const active = normalizeCardSearchState(state);
  try {
    const response = hasSearchableState(active)
      ? await client.searchCards(mapSearchStateToSdkParams(active))
      : await client.listCards({
          limit: active.limit,
          after: active.cursor ?? undefined,
        });
    return {
      state,
      cards: response.data,
      hasMore: response.meta.page?.hasMore ?? false,
      nextCursor: response.meta.page?.nextCursor ?? null,
    };
  } catch (error) {
    console.warn("browse first page failed; the browser will load it", error);
    return undefined;
  }
}

/** Page size `useSetBrowse` asks for; the first page must match it. */
const SET_PAGE_LIMIT = 40;

/** First page of /sets, fetched the way `useSetBrowse` does. */
export async function loadSetsFirstPage(
  query: string,
  category: CardApiSetCategory | null,
): Promise<SetBrowseInitialData | undefined> {
  const client = createCachedServerClient();
  try {
    const response = await client.listSets({
      limit: SET_PAGE_LIMIT,
      q: query || undefined,
      category: category ?? undefined,
    });
    return {
      query,
      category,
      sets: response.data,
      hasMore: response.meta.page?.hasMore ?? false,
      nextCursor: response.meta.page?.nextCursor ?? null,
    };
  } catch (error) {
    console.warn("sets first page failed; the browser will load it", error);
    return undefined;
  }
}

export interface SitemapCard {
  id: string;
  name: string;
  shortId?: string;
  updatedAt: string;
}

/** ~930 sets on 2026-12-11; the cap only stops a runaway loop. */
const MAX_SET_PAGES = 30;

/** Every set for the sitemap (~10 requests). */
export async function listAllSetsForSitemap(): Promise<CardApiSet[]> {
  const client = createCachedServerClient(SITEMAP_REVALIDATE_SECONDS);
  const sets: CardApiSet[] = [];
  let after: string | undefined;
  for (let page = 0; page < MAX_SET_PAGES; page += 1) {
    const response = await client.listSets({ limit: PAGE_LIMIT, after });
    sets.push(...response.data);
    const next = response.meta.page?.nextCursor ?? undefined;
    if (!response.meta.page?.hasMore || !next) {
      break;
    }
    after = next;
  }
  return sets;
}

/** Every card id for the sitemap (~90 requests for the full catalog). */
export async function listAllCardsForSitemap(): Promise<SitemapCard[]> {
  const client = createCachedServerClient(SITEMAP_REVALIDATE_SECONDS);
  const cards: SitemapCard[] = [];
  let after: string | undefined;

  while (true) {
    const page = await client.listCardsPage({ limit: PAGE_LIMIT, after });
    for (const card of page.items) {
      cards.push({
        id: card.id,
        name: card.name,
        shortId: card.shortId,
        updatedAt: card.updatedAt,
      });
    }
    if (!page.hasMore || !page.nextCursor) {
      return cards;
    }
    after = page.nextCursor;
  }
}

/** B1 printings read for a set page; the biggest sets have ~500. */
const MAX_SET_GALLERY_PAGES = 10;
/** Fallback before B1: cards found by the set code. */
const MAX_SET_SEARCH_PAGES = 5;

export type SetCards =
  /** One tile per printing (card-api B1). `missing`: printings whose card didn't load. */
  | { kind: "gallery"; rows: GalleryRow[]; missing: number; truncated: boolean }
  /** One tile per card, from a search by set code (card-api before B1). */
  | { kind: "cards"; cards: CardApiCard[]; truncated: boolean };

export interface SetPageData {
  set: CardApiSet;
  /** Missing when neither the gallery nor the search loaded. */
  cards?: SetCards;
}

/** A set and its cards. `null` means no such set. */
export const loadSetPageData = cache(
  async (setId: string): Promise<SetPageData | null> => {
    if (!isSetId(setId)) {
      return null;
    }
    const client = createCachedServerClient();
    let set: CardApiSet;
    try {
      const response = await client.getSet(setId);
      if (!response.document) {
        return null;
      }
      set = response.document.data;
    } catch (error) {
      if (isCardApiError(error) && error.status === 404) {
        return null;
      }
      throw error;
    }
    return { set, cards: await loadSetCards(client, set) };
  },
);

/**
 * The set's gallery (B1); before card-api serves it (404) or when it fails,
 * the cards a search by the set's first code finds. `undefined` when both fail.
 */
export async function loadSetCards(
  client: Pick<CardApi, "listSetCards" | "getCardsByIds" | "searchCardsPage">,
  set: Pick<CardApiSet, "id" | "codes">,
): Promise<SetCards | undefined> {
  try {
    const printings: CardApiPrinting[] = [];
    let after: string | undefined;
    let truncated = true;
    for (let page = 0; page < MAX_SET_GALLERY_PAGES; page += 1) {
      const response = await client.listSetCards(set.id, { limit: PAGE_LIMIT, after });
      printings.push(...response.data);
      const next = response.meta.page?.nextCursor ?? undefined;
      if (!response.meta.page?.hasMore || !next) {
        truncated = false;
        break;
      }
      after = next;
    }
    const ids = [...new Set(printings.map((printing) => printing.cardId))];
    const batches = await Promise.allSettled(
      chunkIds(ids).map((chunk) => client.getCardsByIds(chunk)),
    );
    const cards = new Map<string, CardApiCard>();
    for (const batch of batches) {
      if (batch.status === "fulfilled") {
        for (const card of batch.value.data) {
          cards.set(card.id, card);
        }
      }
    }
    return { kind: "gallery", ...buildGallery(printings, cards), truncated };
  } catch (error) {
    if (!(isCardApiError(error) && error.status === 404)) {
      console.warn("set gallery failed; searching by set code instead", error);
    }
  }

  const code = set.codes[0];
  if (!code) {
    return undefined;
  }
  try {
    const cards: CardApiCard[] = [];
    let after: string | undefined;
    for (let page = 0; page < MAX_SET_SEARCH_PAGES; page += 1) {
      const response = await client.searchCardsPage({
        sets: [code],
        limit: PAGE_LIMIT,
        after,
      });
      cards.push(...response.items);
      if (!response.hasMore || !response.nextCursor) {
        return { kind: "cards", cards, truncated: false };
      }
      after = response.nextCursor;
    }
    return { kind: "cards", cards, truncated: true };
  } catch (error) {
    console.warn("set cards search failed; the page links to Browse", error);
    return undefined;
  }
}

const HOME_SET_COUNT = 6;
const HOME_CARD_COUNT = 12;

export interface HomePageData {
  /** Newest first (card-api orders sets by release date). */
  newestSets?: CardApiSet[];
  /** Newest printings first (card-api's default card order). */
  newestCards?: CardApiCard[];
}

/** Home page lists; a failed list is left out and the page renders without it. */
export async function loadHomePageData(): Promise<HomePageData> {
  const client = createCachedServerClient();
  const [sets, cards] = await Promise.allSettled([
    client.listSets({ limit: HOME_SET_COUNT }),
    client.listCards({ limit: HOME_CARD_COUNT }),
  ]);
  return {
    newestSets: sets.status === "fulfilled" ? sets.value.data : undefined,
    newestCards: cards.status === "fulfilled" ? cards.value.data : undefined,
  };
}
