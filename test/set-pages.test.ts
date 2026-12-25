import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { CardApiCard, CardApiPrinting } from "@enigmic-co/card-api-contracts";
import { CardApiError } from "@enigmic-co/card-sdk";
import { loadSetCards } from "../lib/catalog.server";
import {
  buildGallery,
  galleryCaption,
  hasSeveralRegions,
  hrefForSetCode,
  isSetId,
  requestedSetPath,
  setCategoryLabel,
  setDetailPath,
} from "../lib/set-pages";

function printing(
  id: string,
  cardId: string,
  overrides: Partial<CardApiPrinting> = {},
): CardApiPrinting {
  return {
    id,
    cardId,
    setId: "LOB-EN",
    setCode: `LOB-EN0${id}`,
    rarity: { name: "Ultra Rare", code: "UR", normalized: "ultra_rare" },
    edition: "1st",
    language: "en",
    region: "north_america",
    ...overrides,
  } as CardApiPrinting;
}
const card = (id: string) => ({ id, name: `Card ${id}` }) as CardApiCard;

describe("set pages", () => {
  it("builds /sets/<code>/<slug> and checks ids", () => {
    const path = setDetailPath({
      id: "LOB-EN",
      name: "Legend of Blue Eyes White Dragon",
    });
    assert.equal(path, "/sets/LOB-EN/legend-of-blue-eyes-white-dragon");
    assert.equal(requestedSetPath("LOB-EN", ["legend-of-blue-eyes-white-dragon"]), path);
    assert.notEqual(
      requestedSetPath("lob-en", ["legend-of-blue-eyes-white-dragon"]),
      path,
    );
    assert.ok(isSetId("LOB-EN"));
    assert.ok(isSetId("yu-gi-oh-world-championship-2026"));
    // A slug id carries no second slug.
    assert.equal(
      setDetailPath({ id: "the-lost-art-promotion-9", name: "The Lost Art Promotion 9" }),
      "/sets/the-lost-art-promotion-9",
    );
    assert.ok(!isSetId("../admin"));
    assert.ok(!isSetId(""));
  });

  it("sends set ids to the set page and printing numbers to Browse", () => {
    const browse = (code: string) => `/browse?set=${code}`;
    assert.equal(hrefForSetCode("LOB-EN", browse), "/sets/LOB-EN");
    assert.equal(hrefForSetCode("26DE-ENC", browse), "/sets/26DE-ENC");
    assert.equal(
      hrefForSetCode("yu-gi-oh-world-championship-2026", browse),
      "/sets/yu-gi-oh-world-championship-2026",
    );
    assert.equal(hrefForSetCode("LOB-EN001", browse), "/browse?set=LOB-EN001");
    assert.equal(hrefForSetCode("LOB-001", browse), "/browse?set=LOB-001");
    assert.equal(hrefForSetCode("LOB-E001", browse), "/browse?set=LOB-E001");
    assert.equal(hrefForSetCode("SDK-001", browse), "/browse?set=SDK-001");
  });

  it("labels Konami categories", () => {
    assert.equal(setCategoryLabel("booster_packs"), "Booster Packs");
    assert.equal(setCategoryLabel("nonsense"), null);
    assert.equal(setCategoryLabel(null), null);
  });

  it("pairs printings with cards, keeps order and counts the missing", () => {
    const { rows, missing } = buildGallery(
      [
        printing("1", "a"),
        printing("2", "gone"),
        printing("3", "a", {
          rarity: { name: "Secret Rare", code: "ScR", normalized: "secret_rare" },
        }),
      ],
      new Map([["a", card("a")]]),
    );
    assert.deepEqual(
      rows.map((row) => row.printing.id),
      ["1", "3"],
    );
    assert.equal(missing, 1);
    assert.equal(hasSeveralRegions(rows), false);
    assert.equal(galleryCaption(rows[1]!, false), "LOB-EN03 · Secret Rare");
    const eu = { printing: printing("4", "a", { region: "europe" }), card: card("a") };
    assert.equal(hasSeveralRegions([...rows, eu]), true);
    assert.equal(galleryCaption(eu, true), "LOB-EN04 · Ultra Rare · Europe");
  });

  it("uses the gallery, batching card lookups by 50", async () => {
    const printings = Array.from({ length: 120 }, (_, i) =>
      printing(String(i), `c${i % 60}`),
    );
    const batches: number[] = [];
    const cards = await loadSetCards(
      {
        listSetCards: async () =>
          ({
            data: printings,
            meta: { page: { hasMore: false, nextCursor: null } },
          }) as never,
        getCardsByIds: async (ids: string[]) => {
          batches.push(ids.length);
          return { data: ids.map(card) } as never;
        },
        searchCardsPage: async () => assert.fail("no fallback"),
      },
      { id: "LOB-EN", codes: ["LOB-EN"] },
    );
    assert.equal(cards?.kind, "gallery");
    assert.deepEqual(batches, [50, 10]);
    assert.equal(cards?.kind === "gallery" && cards.rows.length, 120);
  });

  it("falls back to a set-code search before B1 (404), and gives up when both fail", async () => {
    const searched: unknown[] = [];
    const fallback = await loadSetCards(
      {
        listSetCards: async () => {
          throw new CardApiError({
            status: 404,
            title: "Not found",
            code: "not_found",
          } as never);
        },
        getCardsByIds: async () => assert.fail("not reached"),
        searchCardsPage: async (params: unknown) => {
          searched.push(params);
          return { items: [card("a")], hasMore: false, nextCursor: null };
        },
      },
      { id: "LOB-EN", codes: ["LOB-EN"] },
    );
    assert.deepEqual(fallback, { kind: "cards", cards: [card("a")], truncated: false });
    assert.deepEqual(searched, [{ sets: ["LOB-EN"], limit: 100, after: undefined }]);

    const none = await loadSetCards(
      {
        listSetCards: async () => {
          throw new Error("down");
        },
        getCardsByIds: async () => assert.fail("not reached"),
        searchCardsPage: async () => {
          throw new Error("down");
        },
      },
      { id: "LOB-EN", codes: ["LOB-EN"] },
    );
    assert.equal(none, undefined);
  });
});
