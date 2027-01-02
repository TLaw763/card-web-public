import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { it } from "node:test";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { CardTile, CardArtworkImage, CardToolkitProvider } from "@enigmic-co/card-react";
import type { CardApiCard, CardApiArtwork } from "@enigmic-co/card-api-contracts";
import { createBrowserCardClient } from "../lib/card-client.browser";
import { BrowseCard } from "../components/BrowseCard";
import { cardFacts } from "../lib/card-facts";
import { ArtworkViewer } from "../components/ArtworkViewer";

function recorded(id: string) {
  const response = JSON.parse(
    readFileSync("e2e/fixtures/card-api/" + id + ".json", "utf8"),
  );
  return JSON.parse(response.body).data;
}
const card: CardApiCard = recorded("ea216aef64163570");
const artwork: CardApiArtwork = recorded("53e42de5689ff0e1")[0];

it("renders the browse and image dialog triggers using the toolkit", () => {
  const html = renderToStaticMarkup(
    h(CardToolkitProvider, {
      client: createBrowserCardClient(),
      navigation: { hrefForCard: (id) => "/cards/" + id, navigate: () => {} },
      features: {
        renderCardTile: (card, image) => h(BrowseCard, { card, image }),
        renderArtwork: (artwork, name, children) =>
          h(ArtworkViewer, { artwork, name, children }),
      },
      children: [
        h(CardTile, { key: "tile", card }),
        h(CardArtworkImage, { key: "image", artwork, alt: card.name }),
      ],
    }),
  );
  assert.match(html, /Monster · Level 7/);
  assert.match(html, /Dark · Spellcaster/);
  assert.match(html, /ATK 2500 \/ DEF 2100/);
  assert.match(html, /Enlarge Dark Magician/);
  assert.equal(html.match(/aria-haspopup="dialog"/g)?.length, 2);
  assert.doesNotMatch(html, /<dialog/);
});

it("preserves zero stats, omits link defence and shows spell and trap subtypes", () => {
  const link = cardFacts({ ...card, atk: 0, linkRating: 2 });
  assert.equal(link.stats, "ATK 0");
  assert.equal(link.rating, "Link 2");
  for (const cardType of ["spell", "trap"] as const) {
    const facts = cardFacts({
      ...card,
      cardType,
      spellTrapSubtype: "CONTINUOUS",
      level: null,
    });
    assert.equal(facts.details, "Continuous");
    assert.equal(facts.stats, null);
  }
});

it("keeps unavailable artwork out of the dialog while retaining its fallback", () => {
  for (const variant of [
    { ...artwork, status: "suppressed" as const },
    { ...artwork, status: "unavailable" as const },
    { ...artwork, assets: [] },
  ]) {
    const html = renderToStaticMarkup(
      h(CardToolkitProvider, {
        client: createBrowserCardClient(),
        navigation: { hrefForCard: (id) => "/cards/" + id, navigate: () => {} },
        children: h(ArtworkViewer, {
          artwork: variant,
          name: card.name,
          children: "Fallback",
        }),
      }),
    );
    assert.match(html, /Fallback/);
    assert.doesNotMatch(html, /<button|<dialog/);
  }
});
