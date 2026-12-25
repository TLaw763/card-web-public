import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseSearchUrl } from "@enigmic-co/card-search-core";
import type { CardApiArchetype, CardApiCard } from "@enigmic-co/card-api-contracts";
import {
  archetypeDetailPath,
  filterArchetypes,
  hrefForArchetypesState,
  isArchetypeId,
  parseArchetypeSort,
  releaseYear,
  requestedArchetypePath,
  sortArchetypes,
} from "../lib/archetypes";
import { loadArchetypeMembers, resolveCardArchetypes } from "../lib/catalog.server";
import { BROWSE_PATH, hrefForArchetype } from "../lib/search-url";

describe("card archetypes", () => {
  it("links an archetype to browse filtered by it", () => {
    const href = hrefForArchetype(" Dark Magician ");
    assert.ok(href.startsWith(`${BROWSE_PATH}?`));
    assert.deepEqual(parseSearchUrl(href).archetypes, ["Dark Magician"]);
  });

  it("resolves ids to names and archetype pages in the card's order, leaving unknown ids out", async () => {
    const names = new Map([
      ["a1", "Dark Magician"],
      ["a2", "Magician"],
    ]);
    const archetypes = await resolveCardArchetypes(["a2", "zz", "a1"], async () => names);
    assert.deepEqual(
      archetypes.map(({ id, name }) => [id, name]),
      [
        ["a2", "Magician"],
        ["a1", "Dark Magician"],
      ],
    );
    assert.equal(archetypes[1]!.href, "/archetypes/a1/dark-magician");
  });

  it("doesn't load the list for a card without archetypes", async () => {
    let loads = 0;
    const archetypes = await resolveCardArchetypes([], async () => {
      loads += 1;
      return new Map();
    });
    assert.deepEqual(archetypes, []);
    assert.equal(loads, 0);
  });
});

const ID = "0b1e2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d";

function archetype(
  overrides: Partial<CardApiArchetype> & { name: string },
): CardApiArchetype {
  return {
    id: ID,
    aliases: [],
    updatedAt: "2026-12-05T00:00:00.000Z",
    ...overrides,
  };
}

describe("archetype pages", () => {
  it("builds /archetypes/<uuid>/<slug> and compares it with the request", () => {
    const path = archetypeDetailPath({ id: ID, name: "Blue-Eyes" });
    assert.equal(path, `/archetypes/${ID}/blue-eyes`);
    assert.equal(requestedArchetypePath(ID, ["blue-eyes"]), path);
    assert.notEqual(requestedArchetypePath(ID, undefined), path);
    // A name of symbols only has no slug.
    assert.equal(archetypeDetailPath({ id: ID, name: "@" }), `/archetypes/${ID}`);
  });

  it("accepts only uuids as ids", () => {
    assert.ok(isArchetypeId(ID));
    assert.ok(!isArchetypeId("blue-eyes"));
    assert.ok(!isArchetypeId(`${ID}x`));
  });

  it("filters by name or alias, ignoring case and accents", () => {
    const list = [
      archetype({ name: "Blue-Eyes", aliases: ["BEWD"] }),
      archetype({ name: "Nekroz" }),
      archetype({ name: "Élémentaire" }),
    ];
    assert.deepEqual(
      filterArchetypes(list, "bewd").map((a) => a.name),
      ["Blue-Eyes"],
    );
    assert.deepEqual(
      filterArchetypes(list, " elem ").map((a) => a.name),
      ["Élémentaire"],
    );
    assert.equal(filterArchetypes(list, "  ").length, 3);
  });

  it("sorts by name, card count and first release, undated last", () => {
    const list = [
      archetype({ name: "b", cardCount: 10, firstReleaseDate: "2010-01-01" }),
      archetype({ name: "a", cardCount: 10, firstReleaseDate: null }),
      archetype({ name: "C", cardCount: 50, firstReleaseDate: "2004-05-01" }),
    ];
    const names = (sort: Parameters<typeof sortArchetypes>[1]) =>
      sortArchetypes(list, sort).map((a) => a.name);
    assert.deepEqual(names("name"), ["a", "b", "C"]);
    assert.deepEqual(names("cards"), ["C", "a", "b"]);
    assert.deepEqual(names("newest"), ["b", "C", "a"]);
    assert.deepEqual(names("oldest"), ["C", "b", "a"]);
    assert.deepEqual(
      list.map((a) => a.name),
      ["b", "a", "C"],
      "input untouched",
    );
  });

  it("keeps the index state in the URL without defaults", () => {
    assert.equal(hrefForArchetypesState({ query: "", sort: "name" }), "/archetypes");
    assert.equal(
      hrefForArchetypesState({ query: " blue ", sort: "cards" }),
      "/archetypes?q=blue&sort=cards",
    );
    assert.equal(parseArchetypeSort("newest"), "newest");
    assert.equal(parseArchetypeSort("bogus"), "name");
    assert.equal(parseArchetypeSort(null), "name");
  });

  it("reads the year from a release date", () => {
    assert.equal(releaseYear("2004-03-01"), "2004");
    assert.equal(releaseYear(null), null);
    assert.equal(releaseYear(undefined), null);
  });

  it("pages through members and says when it stopped at the cap", async () => {
    const calls: unknown[] = [];
    const card = (n: number) => ({ id: `c${n}`, name: `Card ${n}` }) as CardApiCard;
    const client = {
      searchCardsPage: async (params: { after?: string; archetypeInName?: boolean }) => {
        calls.push(params);
        const page = params.after ? Number(params.after) : 0;
        return { items: [card(page)], hasMore: page < 9, nextCursor: String(page + 1) };
      },
    };
    const capped = await loadArchetypeMembers(client as never, "Blue-Eyes", true, 3);
    assert.equal(capped.cards.length, 3);
    assert.equal(capped.truncated, true);
    assert.deepEqual(calls[0], {
      archetypes: ["Blue-Eyes"],
      archetypeInName: true,
      limit: 100,
      after: undefined,
    });

    calls.length = 0;
    const all = await loadArchetypeMembers(client as never, "Blue-Eyes", false, 20);
    assert.equal(all.cards.length, 10);
    assert.equal(all.truncated, false);
    assert.equal((calls[0] as { archetypeInName?: boolean }).archetypeInName, undefined);
  });
});
