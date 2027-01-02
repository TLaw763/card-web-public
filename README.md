# cards-web

This repo is `cards-web`, formerly `card-web` (renamed 2026-12-24).

Public card browser for the Enigmic card catalog, live at **https://cards.enigmic.co.za**. Next.js 16 (Turbopack) + React 19; browse, search, sets and card detail pages built from `@enigmic-co/card-react`.

**Tasks:** open work for this app is in [`cards-core/docs/tracker.md`](https://github.com/TLaw763/cards-core/blob/main/docs/tracker.md), one list for all the Cards repos ([D-114](https://github.com/TLaw763/cards-docs/blob/main/docs/decision-register.md)). Open a session there to pick one up.

**Priorities:** speed, stability and security come first in every change. See [Engineering priorities](https://github.com/TLaw763/cards-docs/blob/main/docs/engineering-priorities.md).

## Rendering

Every page arrives as server-rendered HTML; the browser then takes over for anything interactive.

| Route                     | Server renders                                                                                                                                                                    | Then in the browser                                                                                |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `/`                       | Search box, newest sets and cards                                                                                                                                                 | Search submits to `/browse`                                                                        |
| `/browse`                 | First page of results for the URL's query and filters (`noindex` when filtered; canonical `/browse`)                                                                              | Filters, infinite scroll (next 60 from row 4), back/forward                                        |
| `/sets`                   | First page of sets (canonical `/sets`)                                                                                                                                            | Paging, set filters                                                                                |
| `/cards/<id>`             | Card, artworks and printings; title, description, canonical URL, link-preview tags (`lib/card-seo.ts`) and JSON-LD; "Can be hit by", card references and ban list history (below) | Rules picker (state kept in the query string); ZAR estimates per printing (`/v1/estimates`, D-061) |
| `/sets/<id>/<slug>`       | Set name, category, counts, release date and code; its printings (B1 gallery) or, before B1, the cards a search by set code finds                                                 |                                                                                                    |
| `/archetypes`             | Every archetype with card count and first release year (A3)                                                                                                                       | Filter by name or alias, sort; both kept in the query string                                       |
| `/archetypes/<id>/<slug>` | Archetype name, aliases, counts, first release, and its cards (up to 500; `?inName=1` only those named after it)                                                                  |                                                                                                    |
| `/status`                 | API and catalog status                                                                                                                                                            |                                                                                                    |
| `/search`                 | Redirects to `/browse` with the same query (old links)                                                                                                                            |                                                                                                    |

### Browse filters

The filter bar is card-react's: every monster type and attribute, archetype names suggested while typing (`GET /v1/archetypes?q=`), a × on each filter in use, and on phones all of it behind one "Filters" button, with "Show cards" fixed to the bottom of the screen while they are open. The URL holds the filters. `useSearchParams` follows only after the server render, so `components/BrowseExplorer.tsx` writes the address and shows the choice at once, and the next choice builds on it.

### Archetypes (A3)

`/archetypes` lists every archetype from `GET /v1/archetypes` (all pages, one cached list that also names the archetype chips on card pages) and filters it in the browser. An archetype page reads `GET /v1/archetypes/{id}` and its cards from `GET /v1/cards/search?archetype=<name>` (`archetypeInName=true` for "Named …"), up to 5 pages of 100; past that it links to Browse. Archetypes have no short id, so the URL uses the uuid plus a name slug, and an old or missing slug gets a 308. Card pages link each archetype chip to its page. With four nav links, the header uses its phone Menu below `sm`. Code: `lib/archetypes.ts`, `loadAllArchetypes` and `loadArchetypePageData` in `lib/catalog.server.ts`, `components/ArchetypesExplorer.tsx`.

### "Can be hit by" (D-087)

Below the card, a grid of the hand traps that can hit the card's effects, from card-api `GET /v1/cards/{id}/hit-by` (E4), with thumbnails from `GET /v1/cards?ids=` (batches of 50). Hover, keyboard focus or the tile's "What it hits" button shows each effect it hits and what happens; Escape hides it; the tile links to the hand trap. Effects card-api marks "check the ruling" get a badge on the tile. An empty list shows "No hand traps hit this card's effects based on its text"; the line under the grid says it's based on card text, not official rulings (D-084). If hit-by fails, or card-api doesn't serve the route (404, as before the E4 deploy), the section is left out. Code: `lib/hit-by.ts`, `loadCardHitBy` in `lib/catalog.server.ts`, `components/CardHitBy.tsx`. Server-rendered only, so the BFF needs no new route.

Server reads go through `lib/catalog.server.ts` into Next's data cache under the tag `catalog` (refreshed hourly; the sitemap daily). `robots.txt` and `sitemap.xml` list every card. The initial data is handed to the `@enigmic-co/card-react` views (`initialData`), so they don't refetch on load.

The browser never calls card-api directly: `app/api/cards/[...path]` is a server-side proxy (BFF) that adds the card-api key, rate-limits per client IP and only forwards read routes. Its JSON is cached at Vercel's CDN for 60 s (`stale-while-revalidate` 300 s); browsers revalidate with the release-keyed ETag.

After a release is published or rolled back, card-admin-api's outbox processing calls `/api/revalidate` (once `CARD_WEB_REVALIDATE_URL` / `CARD_WEB_REVALIDATE_SECRET` are set there; cards-core #20). By hand:

```bash
curl -X POST -H "Authorization: Bearer $CARD_WEB_REVALIDATE_SECRET" https://cards.enigmic.co.za/api/revalidate
```

### Card references (A2) and ban list history (A1)

After the card text and before "Can be hit by", **Card references** lists what the text names, from `GET /v1/cards/{id}/references`: "treated as" links with their scope (always; while in given locations; for one use, D-077), mentions, supported archetypes (linked to their archetype pages), the cards that mention this one (up to 100 named, then "and N more") and those treated as it. It ends with "Read from card text, not official rulings." An empty answer, a 404 (card-api before the A2 deploy) or an error leaves the section out.

Below the card, **Ban list history** shows each format's periods newest first, from `GET /v1/cards/{id}/legality/history?format=` (Advanced, Traditional, Master Duel, Genesys; Genesys as points). Traditional lists built from Advanced are marked with an asterisk. A format that fails is left out. The whole section is left out when none loads (404 before the A1 deploy), or when no format ever changed, since the Format status table already shows a card that was always Unlimited. Code: `lib/card-references.ts`, `lib/legality-history.ts`, `loadCardReferences` and `loadLegalityHistory` in `lib/catalog.server.ts`, `components/CardReferences.tsx`, `components/CardLegalityHistory.tsx`. Server-rendered, so the BFF needs no new route. The e2e fixtures for both are hand-made until the deploy.

### Set pages (B1)

`/sets/<id>/<slug>` reads `GET /v1/sets/{id}` (live set ids are the set code, e.g. `LOB-EN`, or a name slug for products without one). Its printings come from `GET /v1/sets/{id}/cards`, one tile per printing (a card in three rarities is three tiles), captioned with the printing number and rarity (plus the region when the set has both), with cards from `GET /v1/cards?ids=` in batches of 50. Before card-api serves the gallery (404), or when it fails, the page lists the cards a search by the set's code finds. The set list on `/sets` and the home page's newest sets link here; printing numbers in a card's printings table ("LOB-EN001") still go to Browse filtered by them (`hrefForSetCode` in `lib/set-pages.ts`). The `/sets` list sits in the `(list)` route group so its `loading.tsx` doesn't stream the set pages, where streaming would turn a 404 or 308 into a 200.

## Packages

The card UI, search state and API client (`@enigmic-co/card-api-contracts`, `card-sdk`, `card-search-core`, `card-rules-text`, `card-react`) come from the [cards-core](https://github.com/TLaw763/cards-core) monorepo. They are files on that repo's [releases](https://github.com/TLaw763/cards-core/releases), and this app keeps its copy in `vendor/` (`file:` dependencies plus `pnpm.overrides` so the packages' references to each other resolve to the same files). No registry and no token are needed, in CI, on Vercel or locally.

To move to the newest release:

```bash
# from cards-core:
scripts/update-app-packages.sh ../cards-web --check   # only list what is behind
scripts/update-app-packages.sh ../cards-web
```

It checks the files, swaps them everywhere they are named and runs the install. Then run the checks under [Develop](#develop). How releases work: cards-core `docs/client-packages.md`.

## Develop

```bash
pnpm install
cp .env.example .env.local   # card-api origin and key
pnpm dev                     # http://localhost:3000
pnpm lint && pnpm typecheck && pnpm test && pnpm build
```

### Smoke tests (Playwright)

`pnpm test:e2e` runs the tests in `e2e/` (the Browse filters are in `filters.spec.ts`) in Chromium against `next start` (port 3200), with `e2e/card-api-stub.mjs` standing in for card-api. The stub replays responses saved in `e2e/fixtures/card-api/`, so the tests need no key or network. Build first; the first time, run `pnpm exec playwright install chromium`.

Ports 3200 (site) and 3901 (stub) can be changed with `E2E_WEB_PORT` and `E2E_CARD_API_PORT` (on imac-server, `dev` may only use 3000-3001 and 3100-3199, e.g. `E2E_WEB_PORT=3150 E2E_CARD_API_PORT=3151 pnpm test:e2e`).

**Hand-made fixtures (until the E4 deploy):** card-api doesn't serve hit-by yet, so the "Can be hit by" fixtures were written by hand (each has a `handMade` field): Dark Magician's empty hit-by, and Dark Time Wizard's page (card, artworks, empty printings, legality, Genesys, hit-by with Ash Blossom and Droll, and the two hand traps' cards). Once card-api serves hit-by, delete them (`grep -l '"handMade"' e2e/fixtures/card-api/*.json | xargs rm`), point the populated test at a real card that hand traps hit, and run `pnpm e2e:record`. Recording before then saves 404s and breaks those tests.

When the tests start asking for something new (the stub logs `no fixture for …`) or the data should be refreshed, run `pnpm e2e:record`: it forwards to the card-api in `.env.local` and rewrites the fixtures (asset bytes are never saved). The tests also run axe (WCAG 2.2 A/AA) on each page and fail on serious or critical issues.

### Performance budgets

- `pnpm budget` (after `pnpm build`): gzipped JavaScript each page loads on a first visit: runtime, root layout and page chunks, read from the Turbopack manifests (`next build` no longer prints sizes). Limits in `bundle-budget.json`; ~162 kB per page in October 2026 on Next 15, 192-203 kB on Next 16.
- The card preview on Browse isn't in the first load: `BrowseExplorer` fetches it once the page is idle, or the first click does (`lib/card-preview.ts`, `lib/late-module.ts`). The dialog itself opens at once and shows a loading or failed state. Import `components/CardPreview.tsx` only from there. Of what is left on every page, ~35 kB is zod and the API schemas and ~9 kB `tailwind-merge`, both through the shared packages (CARDS-WEB-04).
- `pnpm lighthouse` (after `pnpm build`): Lighthouse CI, mobile with simulated slow 4G, 3 runs each on `/`, `/browse`, `/sets` and a card page, served by `next start` against the card-api stub. Fails on median CLS > 0.1, LCP > 4 s, TBT > 800 ms or accessibility < 0.95; warns below a 0.9 performance score. Limits in `lighthouserc.json`; reports land in `.lighthouseci/reports/`. These are lab numbers with placeholder images, for catching regressions; real-user numbers need Vercel Speed Insights.

The checks run on our own machine before a merge: `~/.local/bin/ci-slot ~/code/cards-docs/scripts/check-node-local.sh HEAD origin/main`. GitHub repeats them once a week, and checks the image when a pull request changes its files. They are ESLint, Prettier, typecheck, unit tests, build, the bundle budget, the smoke tests, Lighthouse and `pnpm audit --prod` (fails on high or critical). Dependabot opens weekly update PRs; the vendored `@enigmic-co/*` packages are updated by hand (see Packages).

**Audit exceptions:** none. If an advisory has no fix yet, add its GHSA to `pnpm.auditConfig.ignoreGhsas` in `package.json` and list it here with why it's accepted, the fix and a review date; remove both once fixed. (The last one, GHSA-mrhx-c7xc-m3w5 for zod 3, was removed in October 2026 when the vendored packages moved to zod 4.6.7.)

## Colour mode

System (default), light or dark, per D-049. An inline script in `<head>` (`COLOR_MODE_BOOTSTRAP` in `lib/color-mode.ts`, a fixed string so a CSP can allow it by hash) sets `data-color-mode="light|dark"` on `<html>` before first paint from `localStorage["enigmic-color-mode"]` or the OS setting. Tokens in `app/globals.css` switch on that attribute (with `color-scheme`), as do Tailwind's `dark:` variant and card-react's dark badge colours. `components/ColorModeControl.tsx` is the three-way radio group (nav on wide screens, footer always), synced across both and other tabs; it follows OS changes only while set to System. Without JavaScript the site stays light.

## Card images

Card images load straight from the image host `images.enigmic.co.za` (Cloudflare cache in front of card-api, D-021), not through a Vercel function: card-api hands out image-host URLs and `lib/card-image.ts` (`resolveCardImageUrl`) passes them through. A card-api image URL on any other origin (local dev, or the image host not configured) still goes through the BFF's `/api/cards/v1/assets/…`, which adds the key. The CSP's `img-src` allows only this site, `data:` and the image host. `NEXT_PUBLIC_CARD_IMAGE_ORIGIN` overrides the host (build time).

## Brand, icons and footer

- The mark is `app/icon.svg` (favicon and shared header). After changing it, `node scripts/render-icons.mjs` re-renders `app/apple-icon.png` and the manifest icons `public/icon-192.png` / `icon-512.png`; `app/manifest.ts` is the web app manifest.
- Game icons (attributes, monster types, Spell/Trap properties, Level/Rank, Forbidden/Limited) are Konami's, in `public/icons/`, shown next to the text values through card-react's `image.iconUrl` (`lib/card-icons.ts`). Decision D-054 in cards-docs: fan content under the footer's notice, removed on request.
- `components/SiteFooter.tsx`: non-affiliation notice, Konami and YGOPRODeck attribution, and a contact line when `CARD_WEB_CONTACT_EMAIL` is set.

## Deploy

**Runs on imac-server** (Docker, Caddy, Cloudflare tunnel): [docs/hosting-imac.md](docs/hosting-imac.md). Moved from Vercel in December 2026, when crawlers used up the free plan's CPU and Vercel paused the account.

The Vercel project still exists as a fallback, but `cards.enigmic.co.za` no longer points to it. Vercel project `card-web` (region `cpt1`, Node 24.x: pinned in `package.json` `engines`; an open range like `>=22` makes Vercel move to each new major on its own), production branch `main`. Project env: `PUBLIC_CARD_API_ORIGIN`, `CARD_API_SERVICE_TOKEN`, `CARD_WEB_REVALIDATE_SECRET` (optional; enables `/api/revalidate`), `CARD_WEB_CONTACT_EMAIL` (optional; footer contact). No package token is needed (packages are vendored).

The repo is on a personal account because Vercel's Hobby plan can't deploy from org repos. This is a hobby project on free tiers; the `enigmic-co` org is deferred.

## Original v1 theme

Original v1 is the default in development, tests and production. Run `pnpm build` and `pnpm test:e2e` without a theme variable to verify it. Light and dark appearance preferences work independently.

To roll back, set `NEXT_PUBLIC_ENIGMIC_THEME=classic` and rebuild. Remove the variable and rebuild to restore Original v1.

Card Web uses an unchanged snapshot of `enigmic-visual-identity/docs/enigmic-v1.reference.css` from 19 December 2026 in `vendor/enigmic-v1.css` (SHA-256 `75cf539ab38d2faa4771c80018cc28996891bb3ebb16d768d5d56bf2a3112d2a`). Keep application rules in `app/original.css`. Replace the snapshot import with the shared UI export once it ships. The pinned UI 0.4.3 lacks that export.
