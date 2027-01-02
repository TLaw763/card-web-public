import { expect, test } from "@playwright/test";

test.skip(process.env.NEXT_PUBLIC_ENIGMIC_THEME === "classic", "Classic theme build");

test("Original follows appearance and keeps the sticky controls aligned", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await page.goto("/browse");
  const root = page.locator("html");
  await expect(root).toHaveAttribute("data-enigmic-theme", "v1");
  await expect(root).toHaveCSS("--primary", "#69dad0");
  await expect(root).toHaveCSS("--eg-slide", /^0m?s$/);
  const home = page.getByRole("link", { name: "Enigmic Cards home" });
  await expect(home.locator("img")).toHaveJSProperty("naturalWidth", 32);
  const title = home.getByText("Cards", { exact: true });
  await expect(title).toHaveCSS("font-family", /Enigmic Display/);
  expect(
    await page.evaluate(async () => {
      const faces = await document.fonts.load('16px "Enigmic Display"');
      return faces.length;
    }),
  ).toBeGreaterThan(0);
  for (const width of [320, 390, 640, 760, 761, 768, 1024, 1280]) {
    await page.setViewportSize({ width, height: 850 });
    await expect(title).toBeVisible();
    expect(await title.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    const height = width <= 760 ? "60px" : "72px";
    await expect(page.getByRole("banner")).toHaveCSS("height", height);
    await expect(page.getByRole("search", { name: "Browse cards" })).toHaveCSS(
      "top",
      height,
    );
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  }
  await page.emulateMedia({ colorScheme: "light", forcedColors: "active" });
  // The shared header turns the blur off with a 0px token.
  await expect(page.getByRole("banner")).toHaveCSS("backdrop-filter", /none|blur\(0px\)/);
});

test("mobile menu returns focus and navigates to Sets", async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 800 });
  await page.goto("/");
  const menu = page.getByRole("button", { name: "Menu" });
  await menu.click();
  await page.keyboard.press("Escape");
  await expect(menu).toBeFocused();
  await menu.click();
  await page
    .getByRole("navigation", { name: "Menu" })
    .getByRole("link", { name: "Sets" })
    .click();
  await expect(page.getByRole("table")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(640);
});
