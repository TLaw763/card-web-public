import type { CardApiArchetype } from "@enigmic-co/card-api-contracts";
import { cardSlug } from "./detail-url";

export const ARCHETYPES_PATH = "/archetypes";

const ARCHETYPE_UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Archetypes have no short id: their pages are keyed by the uuid. */
export function isArchetypeId(value: string): boolean {
  return ARCHETYPE_UUID_PATTERN.test(value);
}

/** `/archetypes/<uuid>/<slug>`; the slug is for people, only the id is looked up. */
export function archetypeDetailPath(archetype: { id: string; name?: string }): string {
  const slug = archetype.name ? cardSlug(archetype.name) : "";
  return slug
    ? `${ARCHETYPES_PATH}/${archetype.id}/${slug}`
    : `${ARCHETYPES_PATH}/${archetype.id}`;
}

export function requestedArchetypePath(id: string, slug: string[] | undefined): string {
  return slug && slug.length > 0
    ? `${ARCHETYPES_PATH}/${id}/${slug.join("/")}`
    : `${ARCHETYPES_PATH}/${id}`;
}

export const ARCHETYPE_SORTS = ["name", "cards", "newest", "oldest"] as const;
export type ArchetypeSort = (typeof ARCHETYPE_SORTS)[number];

export const ARCHETYPE_SORT_LABELS: Record<ArchetypeSort, string> = {
  name: "Name (A–Z)",
  cards: "Most cards",
  newest: "Newest first",
  oldest: "Oldest first",
};

export function parseArchetypeSort(value: string | null | undefined): ArchetypeSort {
  return ARCHETYPE_SORTS.find((sort) => sort === value) ?? "name";
}

/** Folded for matching: case and accents ignored. */
function fold(value: string): string {
  return value.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/** Archetypes whose name or an alias contains `query` (case and accents ignored). */
export function filterArchetypes<T extends Pick<CardApiArchetype, "name" | "aliases">>(
  archetypes: readonly T[],
  query: string,
): T[] {
  const needle = fold(query.trim());
  if (!needle) {
    return [...archetypes];
  }
  return archetypes.filter(
    (archetype) =>
      fold(archetype.name).includes(needle) ||
      archetype.aliases.some((alias) => fold(alias).includes(needle)),
  );
}

const byName = (left: { name: string }, right: { name: string }) =>
  left.name.localeCompare(right.name, "en", { sensitivity: "base" });

/** Sorted copy; ties and missing values fall back to the name, undated last. */
export function sortArchetypes<
  T extends Pick<CardApiArchetype, "name" | "cardCount" | "firstReleaseDate">,
>(archetypes: readonly T[], sort: ArchetypeSort): T[] {
  const sorted = [...archetypes];
  switch (sort) {
    case "name":
      return sorted.sort(byName);
    case "cards":
      return sorted.sort(
        (left, right) =>
          (right.cardCount ?? 0) - (left.cardCount ?? 0) || byName(left, right),
      );
    case "newest":
    case "oldest": {
      const direction = sort === "newest" ? -1 : 1;
      return sorted.sort((left, right) => {
        const a = left.firstReleaseDate ?? null;
        const b = right.firstReleaseDate ?? null;
        if (a === b) return byName(left, right);
        if (a === null) return 1;
        if (b === null) return -1;
        return direction * a.localeCompare(b) || byName(left, right);
      });
    }
  }
}

/** "2004" from "2004-03-01"; null when there's no date. */
export function releaseYear(date: string | null | undefined): string | null {
  return date && /^\d{4}/.test(date) ? date.slice(0, 4) : null;
}

/** Query string for the index page's state; defaults are left out. */
export function hrefForArchetypesState(input: {
  query: string;
  sort: ArchetypeSort;
}): string {
  const params = new URLSearchParams();
  if (input.query.trim()) {
    params.set("q", input.query.trim());
  }
  if (input.sort !== "name") {
    params.set("sort", input.sort);
  }
  const query = params.toString();
  return query ? `${ARCHETYPES_PATH}?${query}` : ARCHETYPES_PATH;
}
