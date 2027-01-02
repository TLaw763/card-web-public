import { expect, test, type Page } from "@playwright/test";
import { expectNoSeriousA11yViolations } from "./a11y";
import { CARD_PATH, browseTile } from "./browse";

// The card preview on Browse isn't in the page's first load (T-604). These
// tests hold its file back or break it, whatever the build named the file.

const PREVIEW_TEXT = "Genesys points";

test.beforeEach(async ({ page }) => {
  await page.route(/^https?:\/\/(?!127\.0\.0\.1[:/])/, (route) => route.abort());
});

/** Calls `answer` for the preview's file each time the browser asks for it. */
async function onPreviewFile(
  page: Page,
  answer: (attempt: number) => Promise<"send" | "fail">,
) {
  let attempts = 0;
  await page.route(/\/_next\/static\/chunks\/.*\.js/, async (route) => {
    const response = await route.fetch();
    if (!(await response.text()).includes(PREVIEW_TEXT)) {
      await route.fulfill({ response });
    } else if ((await answer(++attempts)) === "fail") {
      await route.abort();
    } else {
      await route.fulfill({ response }).catch(() => undefined);
    }
  });
  return () => attempts;
}

const dialog = (page: Page) => page.getByRole("dialog", { name: "Dark Magician" });

test("the preview loads by itself, after the page", async ({ page }) => {
  const attempts = await onPreviewFile(page, async () => "send");
  await page.goto("/browse?q=dark+magician");
  await expect.poll(attempts).toBe(1);
  await browseTile(page, "Dark Magician").click();
  await expect(dialog(page)).toContainText(PREVIEW_TEXT);
  expect(attempts()).toBe(1);
});

test("Safari, without requestIdleCallback, loads the preview by itself too", async ({
  page,
}) => {
  await page.addInitScript(() => {
    delete (window as Partial<Window>).requestIdleCallback;
  });
  const attempts = await onPreviewFile(page, async () => "send");
  await page.goto("/browse?q=dark+magician");
  expect(await page.evaluate(() => "requestIdleCallback" in window)).toBe(false);
  await expect.poll(attempts).toBe(1);
});

test("slow line: the first click opens the dialog, and the card follows", async ({
  page,
}) => {
  let send = () => {};
  const held = new Promise<void>((resolve) => (send = resolve));
  const attempts = await onPreviewFile(page, async () => {
    await held;
    return "send";
  });
  await page.goto("/browse?q=dark+magician");
  await expect.poll(attempts).toBe(1);

  const tile = browseTile(page, "Dark Magician");
  const preview = dialog(page);
  const close = preview.getByRole("button", { name: "Close" });
  await tile.focus();
  await tile.press("Enter");
  await expect(preview.getByRole("status")).toHaveText("Loading card…");
  await expect(close).toBeFocused();
  await expect(
    preview.getByRole("link", { name: "View full card details" }),
  ).toHaveAttribute("href", CARD_PATH);

  // Closing while it loads works as always.
  await page.keyboard.press("Escape");
  await expect(preview).toBeHidden();
  await expect(tile).toBeFocused();

  await tile.press("Enter");
  await expect(close).toBeFocused();
  // On the link, which goes away when the card arrives.
  await page.keyboard.press("Tab");
  await expect(
    preview.getByRole("link", { name: "View full card details" }),
  ).toBeFocused();
  send();
  await expect(preview).toContainText("The ultimate wizard");
  await expect(preview).toContainText(PREVIEW_TEXT);
  await expect(close).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(tile).toBeFocused();
  expect(attempts()).toBe(1);
});

test("failed load: the page goes on, and the preview can be tried again", async ({
  page,
}) => {
  let broken = true;
  const pageErrors: Error[] = [];
  page.on("pageerror", (error) => pageErrors.push(error));
  const attempts = await onPreviewFile(page, async () => (broken ? "fail" : "send"));
  await page.goto("/browse?q=dark+magician");
  await expect.poll(attempts).toBeGreaterThan(0);

  const tile = browseTile(page, "Dark Magician");
  const preview = dialog(page);
  await tile.click();
  await expect(preview.getByRole("alert")).toContainText("This preview didn’t load");
  await expect(
    preview.getByRole("link", { name: "View full card details" }),
  ).toBeVisible();

  await expectNoSeriousA11yViolations(page);

  broken = false;
  await preview.getByRole("button", { name: "Try again" }).click();
  await expect(preview).toContainText("The ultimate wizard");
  await expect(preview.getByRole("alert")).toBeHidden();
  await expect(preview.getByRole("button", { name: "Close" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(tile).toBeFocused();
  expect(pageErrors).toEqual([]);
});

test("failed load: the link in the dialog still opens the card page", async ({
  page,
}) => {
  await onPreviewFile(page, async () => "fail");
  await page.goto("/browse?q=dark+magician");
  await browseTile(page, "Dark Magician").click();
  await dialog(page).getByRole("link", { name: "View full card details" }).click();
  await expect(page).toHaveURL(CARD_PATH);
  await expect(
    page.getByRole("heading", { level: 1, name: "Dark Magician" }),
  ).toBeVisible();
});
