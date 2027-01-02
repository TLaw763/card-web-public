import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type {
  CardApiCardReferences,
  CardApiLegalityHistory,
  CardApiLegalityHistoryPeriod,
} from "@enigmic-co/card-api-contracts";
import { CardApiError } from "@enigmic-co/card-sdk";
import { loadCardReferences, loadLegalityHistory } from "../lib/catalog.server";
import {
  hasReferences,
  labelForUseKind,
  locationsPhrase,
  treatedAsScope,
} from "../lib/card-references";
import { historyHasChanges, historySection, periodRow } from "../lib/legality-history";

const CARD = "8ef327fe-5507-41e8-bb7d-65520f4b2d34";
const notFound = () =>
  new CardApiError({ status: 404, title: "Not found", code: "not_found" } as never);

function references(
  overrides: Partial<CardApiCardReferences> = {},
): CardApiCardReferences {
  return {
    cardId: CARD,
    mentions: [],
    supports: [],
    treatedAs: [],
    mentionedBy: [],
    mentionedByCount: 0,
    treatedAsBy: [],
    ...overrides,
  };
}

describe("card references", () => {
  it("words locations and uses", () => {
    assert.equal(locationsPhrase(["field"]), "on the field");
    assert.equal(locationsPhrase(["field", "gy"]), "on the field or in the GY");
    assert.equal(
      locationsPhrase(["hand", "field", "gy"]),
      "in the hand, on the field or in the GY",
    );
    assert.equal(locationsPhrase(["moon"]), "moon");
    assert.equal(labelForUseKind("fusion_material"), "Fusion Material");
  });

  it("describes each treated-as scope (D-077)", () => {
    const base = { locations: [], use: null };
    assert.equal(treatedAsScope({ ...base, scope: "always" }), "always");
    assert.equal(
      treatedAsScope({ ...base, scope: "locations", locations: ["field", "gy"] }),
      "while on the field or in the GY",
    );
    assert.equal(
      treatedAsScope({
        ...base,
        scope: "use",
        use: {
          kind: "fusion_material",
          archetype: { id: "a", name: "Invoked" },
        },
      }),
      "as Fusion Material for a “Invoked” monster",
    );
    assert.equal(
      treatedAsScope({
        ...base,
        scope: "use",
        use: { kind: "link_material", archetype: null },
      }),
      "as Link Material",
    );
  });

  it("counts a section with only mentioned-by as non-empty", () => {
    assert.equal(hasReferences(references()), false);
    assert.equal(hasReferences(references({ mentionedByCount: 120 })), true);
    assert.equal(
      hasReferences(references({ supports: [{ id: "a", name: "Magician" }] })),
      true,
    );
  });

  it("loads references, leaving out empty answers, 404s and failures", async () => {
    const full = references({ mentions: [{ id: "c", name: "Dark Magician" }] });
    const loaded = await loadCardReferences(
      {
        getCardReferences: async () =>
          ({ document: { data: full }, notModified: false }) as never,
      },
      CARD,
    );
    assert.deepEqual(loaded, full);

    const empty = await loadCardReferences(
      {
        getCardReferences: async () =>
          ({ document: { data: references() }, notModified: false }) as never,
      },
      CARD,
    );
    assert.equal(empty, undefined);

    for (const failure of [notFound(), new Error("boom")]) {
      const section = await loadCardReferences(
        {
          getCardReferences: async () => {
            throw failure;
          },
        },
        CARD,
      );
      assert.equal(section, undefined);
    }
  });
});

function period(
  overrides: Partial<CardApiLegalityHistoryPeriod>,
): CardApiLegalityHistoryPeriod {
  return {
    effectiveFrom: "2024-01-01",
    effectiveUntil: null,
    source: "official",
    releases: [],
    ...overrides,
  };
}

function history(
  format: CardApiLegalityHistory["format"],
  periods: CardApiLegalityHistoryPeriod[],
): CardApiLegalityHistory {
  return { cardId: CARD, format, region: "north_america", periods };
}

describe("ban list history", () => {
  it("labels ban statuses, Genesys points and derived lists", () => {
    assert.deepEqual(periodRow(period({ status: "semi_limited", maxCopies: 2 })), {
      from: "2024-01-01",
      until: null,
      derived: false,
      label: "Semi-Limited",
      banStatus: "Semi-Limited",
    });
    assert.equal(periodRow(period({ points: 1 })).label, "1 point");
    assert.equal(periodRow(period({ points: 33 })).label, "33 points");
    assert.equal(periodRow(period({ points: 33 })).banStatus, undefined);
    assert.equal(
      periodRow(period({ source: "derived", status: "limited" })).derived,
      true,
    );
  });

  it("lists periods newest first", () => {
    const section = historySection(
      "tcg_advanced",
      history("tcg_advanced", [
        period({
          status: "limited",
          effectiveFrom: "2014-01-01",
          effectiveUntil: "2015-07-01",
        }),
        period({ status: "forbidden", effectiveFrom: "2015-07-01" }),
      ]),
    )!;
    assert.equal(section.label, "Advanced");
    assert.deepEqual(
      section.periods.map((row) => row.label),
      ["Forbidden", "Limited"],
    );
    assert.equal(historySection("genesys", undefined), undefined);
  });

  it("shows the section only when some format changed", () => {
    const one = historySection("genesys", history("genesys", [period({ points: 0 })]))!;
    const two = historySection(
      "tcg_advanced",
      history("tcg_advanced", [
        period({ status: "limited", effectiveUntil: "2025-01-01" }),
        period({ status: "unlimited", effectiveFrom: "2025-01-01" }),
      ]),
    )!;
    assert.equal(historyHasChanges([one]), false);
    assert.equal(historyHasChanges([one, two]), true);
  });

  it("loads the formats that answer and drops the section when none changed", async () => {
    const calls: string[] = [];
    const changing = [
      period({ status: "forbidden", effectiveUntil: "2025-04-07" }),
      period({ status: "limited", effectiveFrom: "2025-04-07" }),
    ];
    const sections = await loadLegalityHistory(
      {
        getCardLegalityHistory: async (_id: string, { format }: { format: string }) => {
          calls.push(format);
          if (format === "master_duel") throw notFound();
          if (format === "genesys") throw new Error("boom");
          return {
            document: { data: history(format as never, changing) },
            notModified: false,
          } as never;
        },
      },
      CARD,
    );
    assert.deepEqual(calls, [
      "tcg_advanced",
      "tcg_traditional",
      "master_duel",
      "genesys",
    ]);
    assert.deepEqual(
      sections?.map((section) => section.format),
      ["tcg_advanced", "tcg_traditional"],
    );

    const unchanged = await loadLegalityHistory(
      {
        getCardLegalityHistory: async (_id: string, { format }: { format: string }) =>
          ({
            document: {
              data: history(format as never, [period({ status: "unlimited" })]),
            },
            notModified: false,
          }) as never,
      },
      CARD,
    );
    assert.equal(unchanged, undefined);

    const missing = await loadLegalityHistory(
      {
        getCardLegalityHistory: async () => {
          throw notFound();
        },
      },
      CARD,
    );
    assert.equal(missing, undefined);
  });
});
