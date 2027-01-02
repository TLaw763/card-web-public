import { expect, test } from "@playwright/test";
import { expectNoSeriousA11yViolations } from "./a11y";
import { CARD_PATH, browseTile } from "./browse";

// Everything comes from the app and the stub; images on other hosts would
// make the run depend on the network.
test.beforeEach(async ({ page }) => {
  await page.route(/^https?:\/\/(?!127\.0\.0\.1[:/])/, (route) => route.abort());
});

test("security headers: CSP without eval or plugins, no framing", async ({ request }) => {
  const response = await request.get("/");
  const csp = response.headers()["content-security-policy"] ?? "";
  expect(csp).toContain("object-src 'none'");
  expect(csp).toContain("frame-ancestors 'none'");
  expect(csp).toContain("base-uri 'self'");
  expect(csp).not.toContain("unsafe-eval");
  expect(response.headers()["x-frame-options"]).toBe("DENY");
  expect(response.headers()["x-content-type-options"]).toBe("nosniff");
});

test("home: search box, newest sets and cards", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { level: 1, name: "Enigmic Cards" }),
  ).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Search cards" })).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Newest sets" }).getByRole("listitem"),
  ).toHaveCount(6);
  await expect(
    page.getByRole("region", { name: "Newest cards" }).getByRole("listitem"),
  ).toHaveCount(12);
  await expectNoSeriousA11yViolations(page);
});

test("skip link: first Tab shows it, Enter moves focus into main", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Skip to content" });
  await expect(skip).toBeFocused();
  await expect(skip).toBeInViewport();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();
});

test("home search: suggestions, then submit goes to /browse", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("combobox", { name: "Search cards" }).fill("dark magician");
  await expect(
    page
      .getByRole("listbox", { name: "Card name suggestions" })
      .getByRole("option")
      .first(),
  ).toBeVisible();

  await page.getByRole("button", { name: "Search" }).click();
  await expect(page).toHaveURL(/\/browse\?q=dark(\+|%20)magician/);
  await expect(page.getByRole("combobox", { name: "Find cards" })).toHaveValue(
    "dark magician",
  );
  await expect(browseTile(page, "Dark Magician")).toBeVisible();
});

test("browse: first page is in the server HTML", async ({ page, request }) => {
  const html = await (await request.get("/browse")).text();
  expect(html).toMatch(/href="\/cards\/[0-9a-f-]{36}"/);

  await page.goto("/browse");
  await expect(
    page.getByRole("heading", { level: 1, name: "Browse cards" }),
  ).toBeVisible();
  await expect(page.locator('a[href^="/cards/"]').first()).toBeVisible();
  await expectNoSeriousA11yViolations(page);
});

test("sets: a set link opens the set page with its cards", async ({ page }) => {
  await page.goto("/sets");
  const table = page.getByRole("table", { name: "Catalog sets by product" });
  await expect(table).toBeVisible();

  // First set that has cards (the newest ones can be empty before release).
  const rows = table.locator("tbody tr");
  const count = await rows.count();
  let setLink = null;
  for (let index = 0; index < count; index += 1) {
    const cards = await rows.nth(index).locator("td").first().innerText();
    if (Number(cards.trim()) > 0) {
      setLink = rows.nth(index).getByRole("link");
      break;
    }
  }
  expect(setLink, "no set with cards in the first page").not.toBeNull();

  const name = (await setLink!.innerText()).trim();
  await setLink!.click();
  await expect(page).toHaveURL(/\/sets\/[^/]+/);
  await expect(page.getByRole("heading", { name, level: 1 })).toBeVisible();
  await expect(
    page.getByRole("main").locator('a[href^="/cards/"]').first(),
  ).toBeVisible();
  await expectNoSeriousA11yViolations(page);
});

test("card page: server-rendered with metadata", async ({ page, request }) => {
  await page.goto("/");
  const firstCard = page
    .getByRole("region", { name: "Newest cards" })
    .getByRole("listitem")
    .first();
  const name = (await firstCard.getByRole("heading").innerText()).trim();
  const href = (await firstCard.getByRole("link").getAttribute("href"))!;

  const html = await (await request.get(href)).text();
  expect(html).toContain('type="application/ld+json"');
  expect(html).toContain(`<link rel="canonical"`);

  await page.goto(href);
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  await expect(page).toHaveTitle(`${name} · Enigmic Cards`);
  await expect(page.getByRole("heading", { name: "Card text" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Printings" })).toBeVisible();
  // ZAR estimates (D-061): none exist yet, so every printing says so.
  await expect(page.getByRole("columnheader", { name: "Estimate (ZAR)" })).toBeVisible();
  await expect(page.getByText("No estimate yet").first()).toBeVisible();
  await expectNoSeriousA11yViolations(page);
});

test("unknown card ids return 404", async ({ request }) => {
  expect((await request.get("/cards/not-a-card")).status()).toBe(404);
  expect(
    (await request.get("/cards/00000000-0000-4000-8000-000000000000")).status(),
  ).toBe(404);
});

test("deep links round-trip through back and forward", async ({ page }) => {
  await page.goto("/browse?q=dark+magician");
  const finder = page.getByRole("combobox", { name: "Find cards" });
  await expect(finder).toHaveValue("dark magician");

  const tile = browseTile(page, "Dark Magician");
  await expect(tile).toContainText("ATK 2500 / DEF 2100");
  // Screen readers get what the tile shows, not only the card's name.
  await expect(tile).toHaveAccessibleName(/Dark Magician.*ATK 2500 \/ DEF 2100/);
  await tile.focus();
  await tile.press("Enter");
  const preview = page.getByRole("dialog", { name: "Dark Magician" });
  await expect(preview).toHaveCSS("animation-name", "card-dialog-open");
  await expect(preview).toContainText("Dark · Spellcaster");
  await expect(preview).toContainText("The ultimate wizard");
  await expect(preview).toContainText("TCG Advanced");
  await expect(preview).toContainText("Genesys points");
  const previewImage = preview.getByRole("button", { name: "Enlarge Dark Magician" });
  await previewImage.click();
  const magnify = page.getByRole("button", { name: "Magnify image" });
  await expect(magnify).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(magnify).toBeHidden();
  await expect(previewImage).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(tile).toBeFocused();
  await tile.click();
  await preview.getByRole("link", { name: "View full card details" }).click();
  await expect(page).toHaveURL(CARD_PATH);
  await expect(
    page.getByRole("heading", { level: 1, name: "Dark Magician" }),
  ).toBeVisible();

  const enlarge = page.getByRole("button", { name: "Enlarge Dark Magician" });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await enlarge.click();
  const viewer = page.getByRole("dialog", { name: "Dark Magician" });
  await expect(viewer).toHaveCSS("animation-name", "none");
  await expect(viewer.getByRole("img")).toHaveAttribute("src", /704d9bd6/);
  await viewer.getByRole("button", { name: "Zoom in" }).click();
  await expect(viewer.getByRole("button", { name: "Fit to screen" })).toBeVisible();
  await viewer.getByRole("button", { name: "Close" }).click();
  await expect(enlarge).toBeFocused();

  await page.goBack();
  await expect(page).toHaveURL(/\/browse\?q=dark(\+|%20)magician/);
  await expect(finder).toHaveValue("dark magician");
  await expect(browseTile(page, "Dark Magician")).toBeVisible();

  await page.goForward();
  await expect(page).toHaveURL(CARD_PATH);
  await expect(
    page.getByRole("heading", { level: 1, name: "Dark Magician" }),
  ).toBeVisible();
});

// The sitemap walks the whole catalog (~90 card-api pages), too much to record.
test("robots.txt points at the sitemap", async ({ request }) => {
  const robots = await request.get("/robots.txt");
  expect(robots.status()).toBe(200);
  const text = await robots.text();
  expect(text).toContain("Sitemap:");
  // The blocked crawlers share one group; everyone else keeps the site.
  expect(text).toMatch(
    /User-Agent: meta-webindexer\nUser-Agent: meta-externalagent\nUser-Agent: ElevenlabsCrawler\nDisallow: \/\n/,
  );
  expect(text).toMatch(/User-Agent: \*\nAllow: \/\nDisallow: \/api\/\n/);
});

test("color mode: follows the OS before first paint, no flash", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  // Record the mode as the HTML finishes parsing, before React hydrates.
  await page.addInitScript(() => {
    document.addEventListener("DOMContentLoaded", () => {
      (window as unknown as { modeAtParse?: string }).modeAtParse =
        document.documentElement.dataset.colorMode;
    });
  });
  await page.goto("/");
  expect(
    await page.evaluate(
      () => (window as unknown as { modeAtParse?: string }).modeAtParse,
    ),
  ).toBe("dark");
  await expect(page.locator("html")).toHaveAttribute("data-color-mode", "dark");
  expect(
    await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme),
  ).toBe("dark");
  await expectNoSeriousA11yViolations(page);

  // An explicit choice beats the OS, from the first paint of the next page.
  await page.evaluate(() => localStorage.setItem("enigmic-color-mode", "light"));
  await page.reload();
  expect(
    await page.evaluate(
      () => (window as unknown as { modeAtParse?: string }).modeAtParse,
    ),
  ).toBe("light");
});

test("color mode: the theme control persists the choice", async ({ page }) => {
  await page.goto("/");
  const footerTheme = page.getByRole("contentinfo").getByRole("group", { name: "Theme" });
  await expect(footerTheme.getByRole("radio", { name: "System" })).toBeChecked();

  await footerTheme.getByRole("radio", { name: "Dark" }).check();
  await expect(page.locator("html")).toHaveAttribute("data-color-mode", "dark");
  // The nav control (wide screens) shows the same choice.
  await expect(
    page.getByRole("banner").getByRole("radio", { name: "Dark" }),
  ).toBeChecked();

  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-color-mode", "dark");
  await expect(footerTheme.getByRole("radio", { name: "Dark" })).toBeChecked();

  const card = page.locator('a[href^="/cards/"]').first();
  await card.click();
  await expect(page).toHaveURL(CARD_PATH);
  await expect(page.locator(".enigmic-card-anatomy-row")).toBeVisible();
  await expectNoSeriousA11yViolations(page);

  await page.getByRole("contentinfo").getByRole("radio", { name: "System" }).check();
  expect(
    await page.evaluate(() => localStorage.getItem("enigmic-color-mode")),
  ).toBeNull();
  await expect(page.locator("html")).toHaveAttribute("data-color-mode", "light");
});

test("browse: sorting changes the order and stays in the link", async ({ page }) => {
  const firstCard = page.locator('a[href^="/cards/"]').first();
  const sort = page.getByRole("combobox", { name: "Sort by" });
  await page.goto("/browse");
  await expect(firstCard).toBeVisible();
  await expect(sort).toHaveValue("newest");

  await sort.selectOption({ label: "Name A to Z" });
  await expect(page).toHaveURL(/\?sort=name$/);
  await expect(firstCard).toContainText("Abyss of the Sacred Beasts");

  // The server renders the first page in the same order.
  const html = await (await page.request.get("/browse?sort=name")).text();
  expect(html.indexOf("Abyss of the Sacred Beasts")).toBeLessThan(
    html.indexOf("Troposphere"),
  );
  await page.reload();
  await expect(sort).toHaveValue("name");
  await expect(firstCard).toContainText("Abyss of the Sacred Beasts");

  await sort.selectOption({ label: "Newest first" });
  await expect(page).toHaveURL(/\/browse$/);
  await expect(firstCard).toContainText("Troposphere");

  await page.goto("/browse?q=dark+magician");
  await expect(sort).toHaveValue("relevance");
});

test("browse: a failed search explains itself and can be retried", async ({ page }) => {
  await page.goto("/browse");
  await expect(page.locator('a[href^="/cards/"]').first()).toBeVisible();

  const fail = (route: import("@playwright/test").Route) =>
    route.fulfill({
      status: 503,
      contentType: "application/problem+json",
      body: JSON.stringify({
        title: "Upstream exploded",
        status: 503,
        code: "unavailable",
      }),
    });
  await page.route("**/api/cards/v1/cards/search**", fail);

  await page.getByRole("combobox").first().fill("dark magician");
  await page.keyboard.press("Enter");
  const alert = page
    .getByRole("alert")
    .filter({ hasText: "Couldn't load cards right now" });
  await expect(alert).toBeVisible();
  await expect(page.getByText("Upstream exploded")).toHaveCount(0);
  await expect(page.getByText("Loading latest cards…")).toHaveCount(0);

  await page.unroute("**/api/cards/v1/cards/search**", fail);
  await alert.getByRole("button", { name: "Try again" }).click();
  await expect(page.locator('a[href^="/cards/"]').first()).toBeVisible();
  await expect(alert).toHaveCount(0);
});

test("browse search: one request per search, even when the server render is slow", async ({
  page,
}) => {
  const searches: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/api/cards/v1/cards/search")) {
      searches.push(request.url());
    }
  });
  await page.goto("/browse");
  await expect(page.locator('a[href^="/cards/"]').first()).toBeVisible();

  // The navigation's server render arriving after the search finished used to
  // rebuild the state and search a second time (CI, 2026-10-13).
  await page.route(/[?&]_rsc=/, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1_500));
    await route.continue();
  });
  await page.getByRole("combobox").first().fill("dark magician");
  await page.keyboard.press("Enter");
  await expect(browseTile(page, "Dark Magician")).toBeVisible();
  await page.waitForTimeout(2_500);
  expect(searches).toHaveLength(1);
});

test("browse search: suggestions open for typed text, not for a link or back", async ({
  page,
}) => {
  await page.goto("/browse?q=dark+magician");
  const box = page.getByRole("combobox", { name: "Find cards" });
  const suggestions = page.getByRole("listbox", { name: "Card name suggestions" });
  await expect(browseTile(page, "Dark Magician")).toBeVisible();
  // Longer than the box waits before it asks for suggestions (250 ms).
  await page.waitForTimeout(1_000);
  await expect(suggestions).toBeHidden();

  await page.goto("/browse");
  await box.fill("dark magician");
  await expect(suggestions).toBeVisible();
  await expect(page).toHaveURL(/[?&]q=dark(\+|%20)magician$/);

  // Typing replaces the address, so back leads to the link opened first.
  await page.goBack();
  await expect(box).toHaveValue("dark magician");
  await page.waitForTimeout(1_000);
  await expect(suggestions).toBeHidden();
});

test("browse search: Enter searches and closes suggestions; arrow keys + Enter open a card", async ({
  page,
}) => {
  await page.goto("/browse");
  const box = page.getByRole("combobox", { name: "Find cards" });
  const suggestions = page.getByRole("listbox", { name: "Card name suggestions" });

  await box.fill("dark magician");
  await expect(suggestions.getByRole("option").first()).toBeVisible();
  // Nothing is highlighted until the arrow keys move into the list.
  await expect(suggestions.getByRole("option", { selected: true })).toHaveCount(0);

  await box.press("Enter");
  await expect(page).toHaveURL(/\/browse\?q=dark(\+|%20)magician/);
  await expect(suggestions).toBeHidden();
  // Still closed once the search has settled (it doesn't reopen on its own).
  await expect(browseTile(page, "Dark Magician")).toBeVisible();
  await expect(suggestions).toBeHidden();

  // Changing the text brings them back; arrow down + Enter opens that card.
  await box.fill("dark magicia");
  await box.fill("dark magician");
  await expect(suggestions.getByRole("option").first()).toBeVisible();
  await box.press("ArrowDown");
  await expect(suggestions.getByRole("option", { selected: true })).toHaveCount(1);
  await box.press("Enter");
  await expect(page).toHaveURL(CARD_PATH);
});

test("browse: 60 cards, and the next 60 load from the 4th row", async ({ page }) => {
  await page.goto("/browse");
  const tiles = page.locator(".enigmic-card-result-list > li");
  await expect(tiles).toHaveCount(60);
  await expect(page.getByRole("button", { name: "Load more results" })).toHaveCount(0);

  // 6 columns at the default viewport: row 4 starts at tile 18.
  await tiles.nth(18).scrollIntoViewIfNeeded();
  await expect(tiles).toHaveCount(120);
  // Not again until row 4 of the new batch.
  await expect(tiles).toHaveCount(120, { timeout: 1_000 });
  // A jump past the trigger row still loads the next page.
  await tiles.nth(110).scrollIntoViewIfNeeded();
  await expect(tiles).toHaveCount(180);
});

// "Can be hit by" (D-087). The hit-by fixtures are hand-made until card-api
// serves the route (E4); see the README.
test("can be hit by: grid of hand traps, details on hover, focus and tap", async ({
  page,
}) => {
  await page.goto("/cards/8ef327fe-5507-41e8-bb7d-65520f4b2d34");
  const section = page.getByRole("region", { name: "Can be hit by" });
  await expect(section).toBeVisible();
  // Right after the card text, in the card's column (D-087).
  const cardText = page.getByRole("heading", { name: "Card text" });
  const textBox = (await cardText.boundingBox())!;
  const sectionBox = (await section.boundingBox())!;
  expect(sectionBox.y).toBeGreaterThan(textBox.y);
  expect(Math.abs(sectionBox.x - textBox.x)).toBeLessThan(2);
  await expect(
    page.getByRole("group", { name: "Card overview" }).getByRole("region", {
      name: "Can be hit by",
    }),
  ).toBeVisible();
  const tiles = section.getByRole("list", { name: "Hand traps" }).locator(":scope > li");
  await expect(tiles).toHaveCount(2);
  await expect(tiles.nth(0).getByRole("heading")).toHaveText(
    "Ash Blossom & Joyous Spring",
  );
  await expect(tiles.nth(0).getByText("Check the ruling", { exact: true })).toBeVisible();
  await expect(
    section.getByText("Based on card text, not official rulings."),
  ).toBeVisible();

  // Hover.
  const ashOutcome = section.getByText("Ash Blossom & Joyous Spring negates the effect.");
  await expect(ashOutcome).toBeHidden();
  await tiles.nth(0).getByRole("link").hover();
  await expect(ashOutcome).toBeVisible();
  await expect(
    section.getByText("Check the ruling: only if that option is chosen."),
  ).toBeVisible();
  // Escape dismisses it while still hovered (WCAG 1.4.13).
  await page.keyboard.press("Escape");
  await expect(ashOutcome).toBeHidden();
  await page.mouse.move(0, 0);

  // Keyboard focus: the link is described by the details.
  const drollLink = tiles.nth(1).getByRole("link");
  await drollLink.focus();
  await expect(section.getByText("Droll & Lock Bird stops it.")).toBeVisible();
  await expect(drollLink).toHaveAccessibleDescription(/Droll & Lock Bird stops it\./);

  // Tap: the button toggles the details without leaving the page.
  await page.locator("body").focus();
  const button = tiles.nth(1).getByRole("button", { name: "What it hits" });
  await button.click();
  await expect(button).toHaveAttribute("aria-expanded", "true");
  await expect(section.getByText("Droll & Lock Bird stops it.")).toBeVisible();
  await expectNoSeriousA11yViolations(page);
});

test.describe("touch hand trap details", () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 780 } });

  test("keeps the right tile's details inside the grid when resizing", async ({
    page,
  }) => {
    await page.goto("/cards/8ef327fe-5507-41e8-bb7d-65520f4b2d34");
    const grid = page.getByRole("list", { name: "Hand traps" });
    const tile = grid.locator(":scope > li").nth(1);
    await tile.getByRole("button", { name: "What it hits" }).tap();
    const details = tile.locator(":scope > div");
    await expect(details).toBeVisible();
    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 780 });
      await expect
        .poll(async () => {
          const bounds = (await grid.boundingBox())!;
          const box = (await details.boundingBox())!;
          return (
            box.x >= bounds.x - 1 && box.x + box.width <= bounds.x + bounds.width + 1
          );
        })
        .toBe(true);
    }
  });
});

test("can be hit by: empty state for a card nothing hits", async ({ page }) => {
  await page.goto("/cards/6dc69440-2aa5-4fac-ae38-3a7162ce54fc");
  const section = page.getByRole("region", { name: "Can be hit by" });
  await expect(
    section.getByText("No hand traps hit this card's effects based on its text."),
  ).toBeVisible();
});

test("can be hit by: no section when card-api doesn't serve hit-by", async ({ page }) => {
  // No hit-by fixture for this card: the stub answers 404, as card-api did before E4.
  await page.goto("/cards/ac500302-091b-4256-bf2e-3f1387ed4cd0");
  await expect(page.getByRole("heading", { name: "Card text" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Can be hit by" })).toHaveCount(0);
});

const DARK_MAGICIAN_ARCHETYPE = "a3000000-0000-4000-8000-000000000001";

test("archetypes: index filters by name or alias and sorts", async ({ page }) => {
  await page.goto("/archetypes");
  await expect(page.getByRole("heading", { name: "Archetypes", level: 1 })).toBeVisible();
  const items = page.getByRole("main").getByRole("listitem");
  await expect(items).toHaveCount(3);
  await expect(items.nth(0)).toContainText("Dark Magician");
  await expect(items.nth(0)).toContainText("3 cards · since 2002");

  // An alias finds it, and the URL follows.
  await page.getByLabel("Find an archetype").fill("dm");
  await expect(items).toHaveCount(1);
  await expect(page).toHaveURL(/\/archetypes\?q=dm$/);
  await expect(page.getByText("1 of 3 archetypes")).toBeVisible();
  await page.getByLabel("Find an archetype").fill("zzz");
  await expect(page.getByText("No archetype matches")).toBeVisible();
  await page.getByLabel("Find an archetype").fill("");

  await page.getByLabel("Sort").selectOption("cards");
  await expect(page).toHaveURL(/sort=cards/);
  await expect(items.nth(0)).toContainText("Nekroz");
  await expectNoSeriousA11yViolations(page);
});

test("archetypes: a sort chosen while a search is pending is kept", async ({ page }) => {
  await page.goto("/archetypes");
  await expect(page.getByRole("main").getByRole("listitem")).toHaveCount(3);
  // Slow navigations: the search's own URL update comes due during the sort's.
  await page.route(/\/archetypes\?/, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 600));
    await route.continue();
  });

  await page.getByLabel("Find an archetype").fill("dm");
  await page.getByLabel("Sort").selectOption("cards");

  await expect(page).toHaveURL(/\/archetypes\?q=dm&sort=cards$/);
  await expect(page.getByLabel("Sort")).toHaveValue("cards");
});

test("archetypes: typing on while the URL catches up keeps every letter", async ({
  page,
}) => {
  await page.goto("/archetypes");
  await expect(page.getByRole("main").getByRole("listitem")).toHaveCount(3);
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route(/\/archetypes\?q=d(&|$)/, async (route) => {
    await held;
    await route.continue();
  });

  const box = page.getByLabel("Find an archetype");
  const firstUpdate = page.waitForRequest(/\/archetypes\?q=d(&|$)/);
  await box.fill("d");
  await firstUpdate;
  await box.fill("dm");
  release();

  await expect(page).toHaveURL(/\/archetypes\?q=dm$/);
  await expect(box).toHaveValue("dm");

  // Going back in the browser still follows the URL.
  await page.goto("/archetypes?q=nekroz&sort=cards");
  await expect(box).toHaveValue("nekroz");
  await page.goBack();
  await expect(box).toHaveValue("dm");
  await expect(page.getByLabel("Sort")).toHaveValue("name");
});

test("archetypes: a page lists its cards and filters to the named ones", async ({
  page,
}) => {
  // No slug: redirected to the canonical URL.
  await page.goto(`/archetypes/${DARK_MAGICIAN_ARCHETYPE}`);
  await expect(page).toHaveURL(`/archetypes/${DARK_MAGICIAN_ARCHETYPE}/dark-magician`);
  await expect(
    page.getByRole("heading", { name: "Dark Magician", level: 1 }),
  ).toBeVisible();
  await expect(page.getByText("Also called DM")).toBeVisible();
  await expect(page.getByText("First released")).toBeVisible();
  const cards = page.getByRole("region", { name: "Cards" });
  await expect(cards.getByText("Soul Servant")).toBeVisible();

  await page.getByRole("link", { name: "Named “Dark Magician”" }).click();
  await expect(page).toHaveURL(/\?inName=1$/);
  await expect(cards.getByText("Toon Dark Magician")).toBeVisible();
  await expect(cards.getByText("Soul Servant")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Named “Dark Magician”" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expectNoSeriousA11yViolations(page);
});

test("archetypes: a card's archetype links to its page", async ({ page }) => {
  await page.goto("/cards/8ef327fe-5507-41e8-bb7d-65520f4b2d34");
  await page.getByRole("link", { name: "Time Wizard", exact: true }).click();
  await expect(page).toHaveURL(
    /\/archetypes\/a3000000-0000-4000-8000-000000000002\/time-wizard$/,
  );
  await expect(
    page.getByRole("heading", { name: "Time Wizard", level: 1 }),
  ).toBeVisible();
});

test("archetypes: unknown ids return 404", async ({ request }) => {
  const notUuid = await request.get("/archetypes/blue-eyes");
  expect(notUuid.status()).toBe(404);
  const unknown = await request.get("/archetypes/a3000000-0000-4000-8000-0000000000ff");
  expect(unknown.status()).toBe(404);
});

test("card references: what the text names, with links", async ({ page }) => {
  await page.goto("/cards/8ef327fe-5507-41e8-bb7d-65520f4b2d34");
  const section = page.getByRole("region", { name: "Card references" });
  await expect(section).toBeVisible();
  // In the card's column, before "Can be hit by".
  const hitBy = page.getByRole("region", { name: "Can be hit by" });
  expect((await section.boundingBox())!.y).toBeLessThan((await hitBy.boundingBox())!.y);

  await expect(section.getByText("while on the field or in the GY")).toBeVisible();
  await expect(
    section.getByRole("link", { name: "a “Time Wizard” card" }),
  ).toHaveAttribute(
    "href",
    "/archetypes/a3000000-0000-4000-8000-000000000002/time-wizard",
  );
  await expect(section.getByText("Mentioned by 4")).toBeVisible();
  await expect(section.getByText(", and 3 more")).toBeVisible();
  await expect(
    section.getByText("(as Fusion Material for a “Dark Magician” monster)"),
  ).toBeVisible();
  await expect(
    section.getByText("Read from card text, not official rulings."),
  ).toBeVisible();

  await section.getByRole("link", { name: "Troposphere" }).click();
  await expect(
    page.getByRole("heading", { name: "Troposphere", level: 1 }),
  ).toBeVisible();
});

test("ban list history: periods newest first per format", async ({ page }) => {
  await page.goto("/cards/8ef327fe-5507-41e8-bb7d-65520f4b2d34");
  const section = page.getByRole("region", { name: "Ban list history" });
  await expect(section).toBeVisible();
  const advanced = section.getByRole("region", { name: "Advanced history" });
  const rows = advanced.getByRole("listitem");
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(0)).toContainText("Semi-Limited");
  await expect(rows.nth(0)).toContainText("since 7 Apr 2025");
  await expect(rows.nth(2)).toContainText("1 Jan 2014 – 1 Jul 2015");
  // Master Duel's history didn't load (404): that format is left out.
  await expect(section.getByRole("region", { name: "Master Duel history" })).toHaveCount(
    0,
  );
  await expect(section.getByRole("region", { name: "Genesys history" })).toContainText(
    "33 points",
  );
  await expect(section.getByText("* Built from the Advanced list")).toBeVisible();
  await expectNoSeriousA11yViolations(page);
});

test("references and ban history: left out when card-api doesn't serve them", async ({
  page,
}) => {
  // No A1/A2 fixtures for this card: the stub answers 404, as card-api does today.
  await page.goto("/cards/6dc69440-2aa5-4fac-ae38-3a7162ce54fc");
  await expect(page.getByRole("heading", { name: "Card text" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Card references" })).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Ban list history" })).toHaveCount(0);
});

test("set page: one tile per printing once card-api serves the gallery (B1)", async ({
  page,
}) => {
  // No slug: redirected to the canonical URL.
  await page.goto("/sets/JUMP-EN");
  await expect(page).toHaveURL(/\/sets\/JUMP-EN\/[a-z0-9-]+$/);
  const section = page.getByRole("region", { name: "Printings" });
  const tiles = section
    .getByRole("list", { name: "Printings in this set" })
    .getByRole("listitem");
  await expect(tiles).toHaveCount(3);
  // The same card in two rarities is two tiles.
  await expect(tiles.nth(0)).toContainText("JUMP-EN001 · Ultra Rare");
  await expect(tiles.nth(1)).toContainText("JUMP-EN001 · Secret Rare");
  await expectNoSeriousA11yViolations(page);
});

test("set page: before B1, the cards a search by set code finds", async ({ page }) => {
  // No gallery fixture for this set: the stub answers 404, as card-api does today.
  await page.goto("/sets/DEMO-EN");
  const section = page.getByRole("region", { name: "Cards" });
  await expect(section.getByText("Dark Armed, the Dragon of Annihilation")).toBeVisible();
  await expect(page.getByRole("region", { name: "Printings" })).toHaveCount(0);
});

test("set pages: unknown sets return 404, a missing slug a real 308", async ({
  request,
}) => {
  const unknown = await request.get("/sets/NOPE-EN");
  expect(unknown.status()).toBe(404);
  const bare = await request.get("/sets/JUMP-EN", { maxRedirects: 0 });
  expect(bare.status()).toBe(308);
  expect(bare.headers().location).toMatch(
    /^\/sets\/JUMP-EN\/shonen-jump-promotional-card/,
  );
});
