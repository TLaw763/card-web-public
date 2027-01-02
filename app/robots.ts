import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/card-seo";

/**
 * AI crawlers that made ~99% of the requests in one hour (2026-12-23). A card
 * page takes about 10 card-api requests. Search engines and link previews
 * (facebookexternalhit) stay allowed.
 * Caddy on imac-server also refuses these: keep its list the same (cards-core
 * infra/imac/proxy/Caddyfile).
 */
const BLOCKED_CRAWLERS = ["meta-webindexer", "meta-externalagent", "ElevenlabsCrawler"];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: "*", allow: "/", disallow: "/api/" },
      { userAgent: BLOCKED_CRAWLERS, disallow: "/" },
    ],
    sitemap: `${siteUrl()}/sitemap.xml`,
  };
}
