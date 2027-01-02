import type { Page } from "@playwright/test";

/** Dark Magician's page, where his tile on Browse leads. */
export const CARD_PATH = /\/cards\/[0-9a-f-]{36}$/;

/** A Browse tile, found by its heading: the link's name also holds the type and stats. */
export function browseTile(page: Page, name: string) {
  return page
    .getByRole("link")
    .filter({ has: page.getByRole("heading", { name, exact: true }) });
}
