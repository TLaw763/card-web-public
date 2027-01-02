import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { CardApiCard, CardApiCardHitBy } from "@enigmic-co/card-api-contracts";
import { CardApiError } from "@enigmic-co/card-sdk";
import { loadCardHitBy } from "../lib/catalog.server";
import {
  buildHitByTiles,
  chunkIds,
  effectLabel,
  outcomeSentence,
  plainEffectText,
  popoverPosition,
} from "../lib/hit-by";

const ASH = "11111111-1111-4111-8111-111111111111";
const DROLL = "22222222-2222-4222-8222-222222222222";
const TARGET = "33333333-3333-4333-8333-333333333333";

const hitBy: CardApiCardHitBy = {
  cardId: TARGET,
  handTraps: [
    {
      handTrap: { id: ASH, name: "Ash Blossom & Joyous Spring" },
      effects: [
        {
          side: "main",
          blockIndex: 1,
          text: "Add 1 card from your Deck to your hand.",
          result: "negate_effect",
          checkRuling: "only if that option is chosen",
        },
      ],
    },
    {
      handTrap: { id: DROLL, name: "Droll & Lock Bird" },
      effects: [
        {
          side: "pendulum",
          blockIndex: 2,
          text: "Add 1 card from your Deck to your hand.",
          result: "cannot",
          checkRuling: null,
        },
      ],
    },
  ],
};

function card(id: string, name: string, extra: Partial<CardApiCard> = {}): CardApiCard {
  return {
    id,
    name,
    locale: "en",
    status: "verified",
    cardType: "monster",
    rulesText: "",
    archetypeIds: [],
    updatedAt: "2026-12-01T00:00:00.000Z",
    source: { authority: "konami", verifiedAt: "2026-12-01T00:00:00.000Z" },
    ...extra,
  } as CardApiCard;
}

describe("hit-by helpers", () => {
  it("labels effects by side and place in the text", () => {
    assert.equal(effectLabel({ side: "main", blockIndex: 1 }), "Effect (1)");
    assert.equal(effectLabel({ side: "pendulum", blockIndex: 2 }), "Pendulum Effect (2)");
  });

  it("says what the hand trap does, with a fallback for rare results", () => {
    assert.equal(
      outcomeSentence("Ash Blossom & Joyous Spring", "negate_activation"),
      "Ash Blossom & Joyous Spring negates the activation.",
    );
    assert.equal(outcomeSentence("X", "mill"), "X can respond to it.");
  });

  it("joins hit-by with card records, keeping card-api's order", () => {
    const cards = new Map([
      [
        ASH,
        card(ASH, "Ash Blossom & Joyous Spring", {
          shortId: "b2c3d4",
          thumbnailUrl: "https://images.enigmic.co.za/v1/assets/" + "a".repeat(64),
        }),
      ],
    ]);
    const tiles = buildHitByTiles(hitBy, cards);
    assert.deepEqual(
      tiles.map((tile) => [tile.name, tile.href, tile.checkRuling]),
      [
        ["Ash Blossom & Joyous Spring", "/cards/b2c3d4/ash-blossom-joyous-spring", true],
        // Its card didn't load: linked by uuid, no thumbnail.
        ["Droll & Lock Bird", `/cards/${DROLL}`, false],
      ],
    );
    assert.equal(tiles[1]!.thumbnailUrl, null);
    assert.deepEqual(tiles[0]!.effects[0], {
      label: "Effect (1)",
      text: "Add 1 card from your Deck to your hand.",
      outcome: "Ash Blossom & Joyous Spring negates the effect.",
      checkRuling: "only if that option is chosen",
    });
  });

  it("turns card-text line breaks into spaces", () => {
    assert.equal(
      plainEffectText("Activate 1 of these effects;<br>●Add 1 card.<BR/> Then  draw."),
      "Activate 1 of these effects; ●Add 1 card. Then draw.",
    );
  });

  it("aligns the last two tiles of a five-column grid away from the rules panel", () => {
    const grid = { left: 320, right: 1008 };
    const viewport = { width: 1600, height: 800 };
    const popover = { width: 288, height: 200 };
    for (const [column, expected] of [320, 460, 600, 580, 720].entries()) {
      const left = 320 + column * 140;
      const tile = { left, right: left + 128, top: 100, bottom: 400 };
      assert.deepEqual(popoverPosition(tile, grid, popover, viewport), {
        left: expected,
        top: 400,
      });
    }
  });

  it("keeps details within phone margins and flips above a low tile", () => {
    const grid = { left: 20, right: 340 };
    const tile = { left: 186, right: 340, top: 500, bottom: 670 };
    const viewport = { width: 360, height: 700 };
    const popover = { width: 288, height: 200 };
    assert.deepEqual(popoverPosition(tile, grid, popover, viewport), {
      left: 52,
      top: 300,
    });
    assert.deepEqual(
      popoverPosition({ ...tile, top: 100, bottom: 500 }, grid, popover, viewport),
      { left: 52, top: 484 },
    );
    const narrow = { left: 16, right: 284 };
    assert.equal(
      popoverPosition(
        { ...tile, ...narrow },
        narrow,
        { width: 268, height: 200 },
        { ...viewport, width: 300 },
      ).left,
      16,
    );
  });

  it("batches ids by 50", () => {
    const ids = Array.from({ length: 101 }, (_, i) => String(i));
    assert.deepEqual(
      chunkIds(ids).map((chunk) => chunk.length),
      [50, 50, 1],
    );
    assert.deepEqual(chunkIds([]), []);
  });
});

describe("loadCardHitBy", () => {
  const meta = { dataVersion: "v", requestId: "r" };

  it("returns tiles, and a failed card batch only costs thumbnails", async () => {
    const section = await loadCardHitBy(
      {
        getCardHitBy: async () => ({
          document: { data: hitBy, meta },
          notModified: false,
        }),
        getCardsByIds: async () => {
          throw new Error("batch down");
        },
      },
      TARGET,
    );
    assert.equal(section?.tiles.length, 2);
    assert.ok(section?.tiles.every((tile) => tile.thumbnailUrl === null));
  });

  it("an empty list is a real answer (the empty state), not a failure", async () => {
    const section = await loadCardHitBy(
      {
        getCardHitBy: async () => ({
          document: { data: { cardId: TARGET, handTraps: [] }, meta },
          notModified: false,
        }),
        getCardsByIds: async () => assert.fail("no ids to look up"),
      },
      TARGET,
    );
    assert.deepEqual(section, { tiles: [] });
  });

  it("hides the section when card-api has no hit-by route yet (404) or fails", async () => {
    const notFound = new CardApiError({
      status: 404,
      title: "Not found",
      code: "not_found",
    } as never);
    for (const failure of [notFound, new Error("boom")]) {
      const section = await loadCardHitBy(
        {
          getCardHitBy: async () => {
            throw failure;
          },
          getCardsByIds: async () => assert.fail("not reached"),
        },
        TARGET,
      );
      assert.equal(section, undefined);
    }
  });
});
