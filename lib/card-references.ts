import type {
  CardApiCardReferences,
  CardApiTreatedAs,
  CardApiTreatedAsLocation,
} from "@enigmic-co/card-api-contracts";

/** What the card page needs from `GET /v1/cards/{id}/references` (A2). */
export type ReferencesSection = CardApiCardReferences;

const LOCATION_PHRASES: Record<CardApiTreatedAsLocation, string> = {
  field: "on the field",
  field_zone: "in the Field Zone",
  gy: "in the GY",
  hand: "in the hand",
  deck: "in the Deck",
  banished: "while banished",
};

/** "on the field or in the GY"; unknown locations keep their code. */
export function locationsPhrase(locations: readonly string[]): string {
  const phrases = locations.map(
    (location) => LOCATION_PHRASES[location as CardApiTreatedAsLocation] ?? location,
  );
  if (phrases.length <= 1) {
    return phrases[0] ?? "";
  }
  return `${phrases.slice(0, -1).join(", ")} or ${phrases[phrases.length - 1]}`;
}

/** "fusion_material" → "Fusion Material". */
export function labelForUseKind(kind: string): string {
  return kind
    .split(/[_\s]+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

/** The scope of a "treated as" link, after the target's name. */
export function treatedAsScope(
  link: Pick<CardApiTreatedAs, "scope" | "locations" | "use">,
): string {
  switch (link.scope) {
    case "always":
      return "always";
    case "locations":
      return link.locations.length > 0 ? `while ${locationsPhrase(link.locations)}` : "";
    case "use": {
      if (!link.use) {
        return "for one use";
      }
      const use = `as ${labelForUseKind(link.use.kind)}`;
      return link.use.archetype
        ? `${use} for a “${link.use.archetype.name}” monster`
        : use;
    }
    default:
      return "";
  }
}

/** Whether the section has anything to show; an empty one is left out. */
export function hasReferences(references: ReferencesSection): boolean {
  return (
    references.mentions.length > 0 ||
    references.supports.length > 0 ||
    references.treatedAs.length > 0 ||
    references.mentionedByCount > 0 ||
    references.treatedAsBy.length > 0
  );
}
