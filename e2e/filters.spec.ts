import { expect, test, type Page } from "@playwright/test";
import { expectNoSeriousA11yViolations } from "./a11y";

// The Browse filters, on a phone (folded behind one button) and a computer.
// Cards and suggestions are recorded from card-api, unless a test says otherwise.

const trigger = (page: Page, label: string) =>
  page.locator("summary", {
    has: page.locator(".enigmic-filter-dropdown-label", {
      hasText: new RegExp(`^${label}$`),
    }),
  });
const value = (page: Page, label: string) =>
  trigger(page, label).locator(".enigmic-filter-dropdown-value");
const options = (page: Page, label: string) =>
  page.getByRole("group", { name: label, exact: true });
const fold = (page: Page) => page.getByRole("button", { name: /^Filters/ });
const tiles = (page: Page) => page.locator(".enigmic-card-result-list > li");
const suggestions = (page: Page) =>
  page.getByRole("listbox", { name: "Archetype suggestions" }).getByRole("option");

function archetypes(names: string[], hasMore = false) {
  return {
    data: names.map((name, index) => ({
      id: `a3000000-0000-4000-8000-${String(index).padStart(12, "0")}`,
      name,
      aliases: [],
      cardCount: 12,
      updatedAt: "2026-12-14T00:00:00.000Z",
    })),
    meta: {
      dataVersion: "e2e",
      requestId: "00000000-0000-4000-8000-000000000000",
      page: { limit: 100, hasMore, nextCursor: hasMore ? "next" : null },
    },
  };
}

test.beforeEach(async ({ page }) => {
  await page.route(/^https?:\/\/(?!127\.0\.0\.1[:/])/, (route) => route.abort());
});

for (const { name, viewport, phone } of [
  { name: "phone", viewport: { width: 375, height: 667 }, phone: true },
  { name: "computer", viewport: { width: 1280, height: 800 }, phone: false },
]) {
  test.describe(name, () => {
    test.use({ viewport, hasTouch: phone });

    /** Opens Browse and, on a phone, the filters. */
    async function openFilters(page: Page, query = "") {
      await page.goto(`/browse${query}`);
      await expect(page.getByRole("search", { name: "Browse cards" })).toBeVisible();
      if (phone) {
        await expect(trigger(page, "Set")).toBeHidden();
        await fold(page).click();
      } else {
        await expect(fold(page)).toBeHidden();
      }
      await expect(trigger(page, "Set")).toBeVisible();
      await expect(page.getByRole("button", { name: "Show cards" })).toBeVisible({
        visible: phone,
      });
    }

    test("Machine and an archetype can be chosen, then cleared", async ({ page }) => {
      await openFilters(page);
      await trigger(page, "Card type").click();
      await page.getByRole("radio", { name: "Monster" }).click();

      await trigger(page, "Attribute").click();
      await expect(options(page, "Attribute").getByRole("checkbox")).toHaveCount(7);
      await trigger(page, "Monster type").click();
      await expect(options(page, "Monster type").getByRole("checkbox")).toHaveCount(25);
      await options(page, "Monster type").getByLabel("Machine").check();
      await expect(page).toHaveURL(/\?type=monster&race=MACHINE$/);
      await expect(tiles(page)).toHaveCount(60);
      await expect(tiles(page).filter({ hasText: "Machine" })).toHaveCount(60);

      // The archetype by keyboard. Half a name can't be added: it matches nothing.
      await page.keyboard.press("Escape");
      await expect(trigger(page, "Monster type")).toBeFocused();
      await trigger(page, "Archetype").focus();
      await page.keyboard.press("Enter");
      await page.keyboard.press("Tab");
      const box = page.getByRole("combobox", { name: "Add archetype" });
      await expect(box).toBeFocused();
      await box.fill("cybe");
      await expect(suggestions(page).first()).toContainText("Cyber");
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(/\?type=monster&race=MACHINE$/);
      await box.fill("cyber dragon");
      await expect(suggestions(page)).toHaveCount(1);
      await page.keyboard.press("ArrowDown");
      await page.keyboard.press("Enter");
      await expect(value(page, "Archetype")).toHaveText("Cyber Dragon");
      await expect(tiles(page).filter({ hasText: "Cyber Dragon Core" })).toHaveCount(1);
      await expect(tiles(page).filter({ hasNotText: "Machine" })).toHaveCount(0);

      // The button goes away with the filters, but the keyboard stays in the bar.
      await page.getByRole("button", { name: "Clear filters (3)" }).focus();
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(/\/browse$/);
      await expect(phone ? fold(page) : trigger(page, "Card type")).toBeFocused();
    });

    test("open filters are accessible", async ({ page }) => {
      await openFilters(page, "?type=monster&race=MACHINE&archetype=Cyber+Dragon");
      await expect(tiles(page).first()).toBeVisible();
      await trigger(page, "Monster type").click();
      await expect(options(page, "Monster type")).toBeVisible();
      await expectNoSeriousA11yViolations(page);
      await trigger(page, "Archetype").click();
      await page.getByRole("combobox", { name: "Add archetype" }).fill("cybe");
      await expect(suggestions(page).first()).toBeVisible();
      await page.keyboard.press("ArrowDown");
      await expectNoSeriousA11yViolations(page);
    });

    test("a link with several filters: each one shows and clears", async ({ page }) => {
      await openFilters(
        page,
        "?type=monster&attribute=LIGHT&race=MACHINE&archetype=Cyber+Dragon&atkMin=2000",
      );
      await expect(value(page, "Card type")).toHaveText("Monster");
      await expect(value(page, "Attribute")).toHaveText("Light");
      await expect(value(page, "Monster type")).toHaveText("Machine");
      await expect(value(page, "Archetype")).toHaveText("Cyber Dragon");
      await expect(value(page, "ATK")).toContainText("2000");
      await expect(tiles(page).first()).toContainText("Light · Machine");
      await expect(page.getByRole("button", { name: "Clear filters (5)" })).toBeVisible();

      await page.getByRole("button", { name: "Clear Attribute" }).click();
      await expect(value(page, "Attribute")).toHaveText("Any");
      await expect(trigger(page, "Attribute")).toBeFocused();
      await expect(page).not.toHaveURL(/attribute=/);
      await expect(page).toHaveURL(/race=MACHINE/);

      // Monster filters go when the card type does; the archetype stays.
      await trigger(page, "Card type").click();
      await page.getByRole("radio", { name: "Spell" }).click();
      await expect(page).toHaveURL(/\?type=spell&archetype=Cyber(\+|%20)Dragon$/);
      await expect(trigger(page, "Monster type")).toHaveCount(0);
      await expect(tiles(page).first()).toContainText("Spell");
    });

    test("an old link without results says so and can be widened", async ({ page }) => {
      await openFilters(page, "?race=DRAGON&archetype=Cyber+Dragon");
      await expect(page.getByText("No cards match this search.")).toBeVisible();
      // The link has no card type, but its monster filter still applies.
      await expect(value(page, "Monster type")).toHaveText("Dragon");
      await page.getByRole("button", { name: "Clear Monster type" }).click();
      await expect(tiles(page).first()).toBeVisible();
      await expect(page).toHaveURL(/archetype=Cyber(\+|%20)Dragon$/);
    });

    test("no more monster types than card-api accepts", async ({ page }) => {
      const ten = [
        "AQUA",
        "BEAST",
        "BEAST_WARRIOR",
        "CYBERSE",
        "DINOSAUR",
        "DIVINE_BEAST",
        "DRAGON",
        "FAIRY",
        "FIEND",
        "MACHINE",
      ];
      const races = ten.map((race) => `race=${race}`).join("&");
      await openFilters(page, `?type=monster&${races}&archetype=Cyber+Dragon`);
      await expect(value(page, "Monster type")).toHaveText("10 selected");
      await trigger(page, "Monster type").click();
      const types = options(page, "Monster type");
      await expect(types.getByText("You can choose up to 10.")).toBeVisible();
      await expect(types.getByLabel("Zombie")).toBeDisabled();
      await expect(types.getByLabel("Machine")).toBeEnabled();
    });

    test("choices made while the server is slow are all kept", async ({ page }) => {
      await openFilters(page, "?type=monster&archetype=Cyber+Dragon");
      await expect(tiles(page).first()).toBeVisible();
      await page.route(/[?&]_rsc=/, async (route) => {
        await new Promise((resolve) => setTimeout(resolve, 1_500));
        await route.continue();
      });
      await trigger(page, "Monster type").click();
      const types = options(page, "Monster type");
      await types.getByLabel("Dragon", { exact: true }).click();
      // Shown before the server has answered.
      await expect(types.getByLabel("Dragon", { exact: true })).toBeChecked({
        timeout: 1_000,
      });
      await types.getByLabel("Machine").click();
      await expect(page).toHaveURL(/race=DRAGON&race=MACHINE/, { timeout: 1_000 });
      await expect(value(page, "Monster type")).toHaveText("2 selected");

      // Opening another page now drops that answer; Back still has the filters.
      await page.getByRole("link", { name: "Enigmic Cards" }).first().click();
      await expect(page).toHaveURL(/\/$/);
      await page.goBack();
      await expect(page).toHaveURL(/race=DRAGON&race=MACHINE/);
      await expect(tiles(page).first()).toContainText("Machine");
      if (phone) {
        await fold(page).click();
      }
      await expect(value(page, "Monster type")).toHaveText("2 selected");
    });

    test("archetype suggestions that arrive late don't replace newer ones", async ({
      page,
    }) => {
      const answered: string[] = [];
      await page.route("**/api/cards/v1/archetypes?**", async (route) => {
        const text = new URL(route.request().url()).searchParams.get("q") ?? "";
        if (text === "cy") {
          await new Promise((resolve) => setTimeout(resolve, 1_500));
        }
        await route
          .fulfill({ json: archetypes(text === "cy" ? ["Cyber Old"] : ["Cyber New"]) })
          .catch(() => undefined);
        answered.push(text);
      });
      await openFilters(page);
      await trigger(page, "Archetype").click();
      const box = page.getByRole("combobox", { name: "Add archetype" });
      const late = page.waitForRequest(/archetypes\?.*q=cy(&|$)/);
      await box.fill("cy");
      await late;
      await box.fill("cyber");
      await expect(suggestions(page)).toHaveText([/^Cyber New/]);
      await expect.poll(() => answered).toEqual(["cyber", "cy"]);
      await expect(suggestions(page)).toHaveText([/^Cyber New/]);
    });

    test("a broad archetype text shows the best eight, and more letters reach the rest", async ({
      page,
    }) => {
      // card-api answers with the first 100 by name; "Zero" is after those.
      const all = [
        ...Array.from({ length: 98 }, (_, i) => `Ancient ${100 + i} Hero`),
        "Ero",
        "Erosion",
        "Zero",
      ];
      await page.route("**/api/cards/v1/archetypes?**", (route) => {
        const text = new URL(route.request().url()).searchParams.get("q") ?? "";
        const found = all.filter((name) => name.toLowerCase().includes(text));
        return route.fulfill({
          json: archetypes(found.slice(0, 100), found.length > 100),
        });
      });
      await openFilters(page);
      await trigger(page, "Archetype").click();
      const box = page.getByRole("combobox", { name: "Add archetype" });
      await box.fill("ero");
      await expect(suggestions(page)).toHaveCount(8);
      await expect(suggestions(page).nth(0)).toContainText("Ero");
      await expect(suggestions(page).nth(1)).toContainText("Erosion");
      await box.fill("zero");
      await expect(suggestions(page)).toHaveText([/^Zero/]);
      await box.fill("zeros");
      await expect(page.getByText("Nothing matches “zeros”.")).toBeVisible();
    });

    test("without suggestions the full archetype name can be typed", async ({ page }) => {
      await page.route("**/api/cards/v1/archetypes?**", (route) =>
        route.fulfill({ status: 503 }),
      );
      await openFilters(page);
      await trigger(page, "Archetype").click();
      await page.getByLabel("Add archetype").fill("Cyber Dragon");
      await expect(page.getByText("Suggestions didn’t load.")).toBeVisible();
      await page.getByRole("button", { name: "Add", exact: true }).click();
      await expect(page).toHaveURL(/\?archetype=Cyber(\+|%20)Dragon$/);
      await expect(tiles(page).first()).toContainText("Cyber");
    });
  });
}

test("phone: folded filters show how many are in use and can be cleared", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto("/browse?type=monster&archetype=Cyber+Dragon");
  await expect(fold(page)).toHaveText(/^Filters \(2\)/);
  await expect(fold(page)).toHaveAttribute("aria-expanded", "false");
  await expect(trigger(page, "Card type")).toBeHidden();
  // Same border as the sort control beside it.
  const border = await page
    .locator(".enigmic-sort-control-field")
    .evaluate((element) => getComputedStyle(element).borderTopColor);
  await expect(fold(page)).toHaveCSS("border-top-color", border);

  await fold(page).click();
  await expect(fold(page)).toHaveAttribute("aria-expanded", "true");
  await expect(value(page, "Archetype")).toHaveText("Cyber Dragon");
  await fold(page).click();
  await expect(trigger(page, "Card type")).toBeHidden();

  await page.getByRole("button", { name: "Clear filters (2)" }).click();
  await expect(page).toHaveURL(/\/browse$/);
  await expect(fold(page)).toHaveText(/^Filters\s*▾$/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
});

// What a phone shows between its own bars: small, middle and large.
for (const viewport of [
  { width: 375, height: 553 },
  { width: 390, height: 664 },
  { width: 412, height: 785 },
]) {
  test(`phone, ${viewport.height}px high: open filters never hide the way back to the cards`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await page.goto("/browse?type=monster");
    const done = page.getByRole("button", { name: "Show cards" });
    await expect(done).toHaveCount(0);
    await fold(page).click();
    await expect(done).toBeInViewport({ ratio: 1 });

    // A long list open, and scrolled as far as it goes: "Filters" can be gone.
    await trigger(page, "Monster type").click();
    await options(page, "Monster type").getByLabel("Machine").check();
    await expect(page).toHaveURL(/race=MACHINE$/);
    await options(page, "Monster type").getByLabel("Zombie").hover();
    for (let turn = 0; turn < 3; turn += 1) {
      await page.mouse.wheel(0, 400);
      await expect(done).toBeInViewport({ ratio: 1 });
    }

    // Nothing in the open filters ends up behind the button.
    await trigger(page, "DEF").focus();
    const last = await trigger(page, "DEF").boundingBox();
    const button = await done.boundingBox();
    expect(last!.y + last!.height).toBeLessThanOrEqual(button!.y);

    await done.click();
    await expect(done).toHaveCount(0);
    await expect(trigger(page, "Card type")).toBeHidden();
    await expect(fold(page)).toBeFocused();
    await expect(fold(page)).toHaveText(/^Filters \(2\)/);
    // Cards in the middle of the screen, wherever the page was scrolled to.
    await expect
      .poll(() =>
        page.evaluate(() =>
          document
            .elementsFromPoint(innerWidth / 4, innerHeight * 0.7)
            .some((element) => element.closest(".enigmic-card-result-list") !== null),
        ),
      )
      .toBe(true);
  });
}
