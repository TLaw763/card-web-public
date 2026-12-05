import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseSearchUrl } from "@enigmic-co/card-search-core";
import { resolveCardArchetypes } from "../lib/catalog.server";
import { BROWSE_PATH, hrefForArchetype } from "../lib/search-url";

describe("card archetypes", () => {
  it("links an archetype to browse filtered by it", () => {
    const href = hrefForArchetype(" Dark Magician ");
    assert.ok(href.startsWith(`${BROWSE_PATH}?`));
    assert.deepEqual(parseSearchUrl(href).archetypes, ["Dark Magician"]);
  });

  it("resolves ids to names in the card's order and leaves unknown ids out", async () => {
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
    assert.equal(archetypes[1]!.href, hrefForArchetype("Dark Magician"));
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
