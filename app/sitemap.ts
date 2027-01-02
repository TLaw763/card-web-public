import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { siteUrl } from "@/lib/card-seo";
import { archetypeDetailPath } from "@/lib/archetypes";
import {
  listAllCardsForSitemap,
  listAllSetsForSitemap,
  loadAllArchetypes,
} from "@/lib/catalog.server";
import { setDetailPath } from "@/lib/set-pages";
import { cardDetailPath } from "@/lib/detail-url";

// Built on request, not at build time (CI has no card-api, and a build
// shouldn't depend on it). The card list comes from the data cache, refreshed
// daily: listing the whole catalog takes ~90 card-api requests.
export const maxDuration = 60;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection();
  const base = siteUrl();
  const pages: MetadataRoute.Sitemap = [
    { url: `${base}/`, changeFrequency: "weekly", priority: 1 },
    { url: `${base}/browse`, changeFrequency: "weekly", priority: 0.8 },
    { url: `${base}/sets`, changeFrequency: "weekly", priority: 0.6 },
    { url: `${base}/archetypes`, changeFrequency: "weekly", priority: 0.6 },
  ];

  const [cards, archetypes, sets] = await Promise.all([
    listAllCardsForSitemap(),
    // A failed archetype or set list costs only those entries.
    loadAllArchetypes().catch(() => []),
    listAllSetsForSitemap().catch(() => []),
  ]);
  return [
    ...pages,
    ...sets.map((set) => ({
      url: `${base}${setDetailPath(set)}`,
      lastModified: set.updatedAt,
      changeFrequency: "monthly" as const,
      priority: 0.5,
    })),
    ...archetypes.map((archetype) => ({
      url: `${base}${archetypeDetailPath(archetype)}`,
      lastModified: archetype.updatedAt,
      changeFrequency: "weekly" as const,
      priority: 0.5,
    })),
    ...cards.map((card) => ({
      url: `${base}${cardDetailPath(card)}`,
      lastModified: card.updatedAt,
      changeFrequency: "monthly" as const,
      priority: 0.5,
    })),
  ];
}
