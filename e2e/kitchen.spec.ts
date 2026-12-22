import { expect, type Page, test } from "@playwright/test";

async function open(page: Page) {
  await page.getByRole("button", { name: "Your kitchen" }).click();
  const panel = page.getByRole("dialog", { name: "Your kitchen" });
  await expect(panel).toBeVisible();
  return panel;
}

test("kitchen panel closes with X, an outside tap and Escape", async ({
  page,
}) => {
  await page.goto("/");

  let panel = await open(page);
  await panel.getByRole("button", { name: "Close" }).click();
  await expect(panel).toBeHidden();

  panel = await open(page);
  await page.mouse.click(10, 10);
  await expect(panel).toBeHidden();

  panel = await open(page);
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();

  // Still works after closing three ways.
  await open(page);
});

test("old /kitchen links open the panel, also with reduced motion", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/kitchen");
  const panel = page.getByRole("dialog", { name: "Your kitchen" });
  await expect(panel.getByLabel("Your name")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
  await expect(page).toHaveURL("/");
});
