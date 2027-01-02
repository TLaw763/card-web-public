import { expect, test, type Page } from "@playwright/test";

// Typing in Browse, key by key with pauses: the search runs in between, and the
// text in the box must survive it (T-041 in cards-collection).

test.beforeEach(async ({ page }) => {
  await page.route(/^https?:\/\/(?!127\.0\.0\.1[:/])/, (route) => route.abort());
});

/** Answers every search with no cards, and keeps what was asked. */
async function recordSearches(page: Page): Promise<URLSearchParams[]> {
  const searches: URLSearchParams[] = [];
  await page.route(/\/api\/cards\/v1\/cards\/search/, async (route) => {
    searches.push(new URL(route.request().url()).searchParams);
    await route.fulfill({
      json: {
        data: [],
        meta: {
          dataVersion: "e2e",
          requestId: "00000000-0000-4000-8000-000000000000",
          page: { limit: 60, hasMore: false, nextCursor: null },
        },
      },
    });
  });
  return searches;
}

async function slowServer(page: Page) {
  await page.route(/[?&]_rsc=/, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1_000));
    // The test can be over by now.
    await route.continue().catch(() => undefined);
  });
}

const box = (page: Page) => page.getByRole("combobox", { name: "Find cards" });

/**
 * Opens a page and waits until React has taken over the box. What is typed
 * before that is lost, which isn't what these tests are about.
 */
async function open(page: Page, path: string) {
  await page.goto(path);
  await expect
    .poll(() =>
      box(page).evaluate((input) =>
        Object.keys(input).some((key) => key.startsWith("__reactProps")),
      ),
    )
    .toBe(true);
}

for (const { name, viewport, phone } of [
  { name: "phone", viewport: { width: 375, height: 667 }, phone: true },
  { name: "computer", viewport: { width: 1280, height: 800 }, phone: false },
]) {
  test.describe(name, () => {
    test.use({ viewport, hasTouch: phone });

    for (const slow of [false, true]) {
      test(`a pause between two words keeps the space${slow ? ", on a slow server" : ""}`, async ({
        page,
      }) => {
        const searches = await recordSearches(page);
        await open(page, "/browse");
        if (slow) {
          await slowServer(page);
        }
        await box(page).pressSequentially("cyber ", { delay: 40 });
        await expect(page).toHaveURL(/\?q=cyber$/);
        await expect.poll(() => searches.length).toBe(1);
        await expect(box(page)).toHaveValue("cyber ");
        await box(page).pressSequentially("dragon", { delay: 40 });
        await expect(page).toHaveURL(/\?q=cyber(\+|%20)dragon$/);
        // Long enough for the slow server's answers to come in.
        await page.waitForTimeout(slow ? 2_500 : 500);
        await expect(box(page)).toHaveValue("cyber dragon");
        expect(searches.map((search) => search.get("q"))).toEqual([
          "cyber",
          "cyber dragon",
        ]);
      });
    }

    test("back shows the text of that search, and × empties the box", async ({
      page,
    }) => {
      await recordSearches(page);
      await open(page, "/browse?q=kuriboh");
      await expect(box(page)).toHaveValue("kuriboh");
      await box(page).fill("cyber ");
      await expect(page).toHaveURL(/\?q=cyber$/);
      await page.getByRole("link", { name: "Enigmic Cards" }).first().click();
      await expect(page).toHaveURL(/\/$/);
      await page.goBack();
      await expect(box(page)).toHaveValue("cyber");
      await page.getByRole("button", { name: "Clear search" }).click();
      await expect(page).toHaveURL(/\/browse$/);
      await expect(box(page)).toHaveValue("");
    });

    test("a range searches once, and Enter or closing doesn't lose it", async ({
      page,
    }) => {
      const searches = await recordSearches(page);
      await open(page, "/browse?type=monster");
      if (phone) {
        await page.getByRole("button", { name: /^Filters/ }).click();
      }
      const openFilter = (label: string) =>
        page
          .locator("summary", {
            has: page.locator(".enigmic-filter-dropdown-label", {
              hasText: new RegExp(`^${label}$`),
            }),
          })
          .click();
      const field = (label: string, bound: "Min" | "Max") =>
        page
          .getByRole("group", { name: label, exact: true })
          .getByRole("spinbutton", { name: bound });

      // The page's own first search may still come in.
      await page.waitForTimeout(500);
      const before = searches.length;
      await openFilter("ATK");
      await field("ATK", "Min").pressSequentially("2500", { delay: 60 });
      await expect(page).toHaveURL(/atkMin=2500$/);
      await expect(field("ATK", "Min")).toHaveValue("2500");
      expect(searches.slice(before).map((search) => [...search].join(";"))).toHaveLength(
        1,
      );

      await field("ATK", "Max").pressSequentially("3000", { delay: 60 });
      await field("ATK", "Max").press("Enter");
      await expect(page).toHaveURL(/atkMax=3000/, { timeout: 400 });

      // Opening the next filter closes this one.
      await field("ATK", "Max").fill("2800");
      await openFilter("DEF");
      await expect(field("ATK", "Max")).toBeHidden();
      await expect(page).toHaveURL(/atkMin=2500&atkMax=2800/);
      await field("DEF", "Min").pressSequentially("20", { delay: 60 });
      await field("DEF", "Min").press("Escape");
      await expect(page).toHaveURL(/atkMin=2500&atkMax=2800&defMin=20/);
      await expect(field("DEF", "Min")).toBeHidden();
    });
  });
}
