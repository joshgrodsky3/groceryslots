import { readFileSync } from "node:fs";
import { expect, type Locator, type Page, test } from "@playwright/test";
import { LEVER } from "../src/lib/spin/lever";
import {
  BUTTON_NAMES,
  REEL_KEYS,
  REEL_LABELS,
  TEST_IDS,
} from "../src/lib/spin/types";

/** Reels land 3 to 5 s after the server answers; allow generous time for the server action and CI runners. */
const LAND_TIMEOUT = 15_000;

/** What "New round" asks for on the first tap. */
const CLEAR = "Tap again to clear";

async function pull(page: Page) {
  await page.getByRole("button", { name: BUTTON_NAMES.pull }).click();
  await expectLanded(page);
}

/** Waits until all three reels have landed and the status line names them. */
async function expectLanded(page: Page) {
  await expect(page.getByTestId(TEST_IDS.status)).toContainText("Cook with", {
    timeout: LAND_TIMEOUT,
  });
  for (const reel of REEL_KEYS) {
    await expect(page.getByTestId(TEST_IDS.reelName(reel))).toHaveText(/\S/, {
      timeout: LAND_TIMEOUT,
    });
  }
}

async function respin(page: Page) {
  await page.getByRole("button", { name: BUTTON_NAMES.respin }).click();
  // The status flips to "Spinning…" as soon as the re-spin starts.
  await expect(page.getByTestId(TEST_IDS.status)).toHaveText("Spinning…");
  await expectLanded(page);
}

async function reelName(page: Page, reel: (typeof REEL_KEYS)[number]) {
  return page.getByTestId(TEST_IDS.reelName(reel)).innerText();
}

test("pull lands three ingredients and offers two re-spins", async ({
  page,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("button", { name: BUTTON_NAMES.pull }),
  ).toBeEnabled();

  await page.getByRole("button", { name: BUTTON_NAMES.pull }).click();

  // With motion on, the scrolling strip is rendered while reels spin.
  await expect(page.getByTestId("reel-strip").first()).toBeVisible({
    timeout: 5_000,
  });

  await expectLanded(page);
  await expect(page.getByTestId(TEST_IDS.respinsLeft)).toHaveText(
    "2 re-spins left",
  );
});

test("locked reel keeps its ingredient through re-spins", async ({ page }) => {
  await page.goto("/");
  await pull(page);

  const produceBefore = await reelName(page, "produce");

  await page
    .getByRole("button", { name: BUTTON_NAMES.lock("produce") })
    .click();
  await expect(
    page.getByRole("button", { name: BUTTON_NAMES.unlock("produce") }),
  ).toHaveAttribute("aria-pressed", "true");

  await respin(page);
  await expect(page.getByTestId(TEST_IDS.respinsLeft)).toHaveText(
    "1 re-spin left",
  );
  expect(await reelName(page, "produce")).toBe(produceBefore);

  await respin(page);
  await expect(page.getByTestId(TEST_IDS.respinsLeft)).toHaveText(
    "0 re-spins left",
  );
  expect(await reelName(page, "produce")).toBe(produceBefore);

  // No re-spins left: only New round remains as an action.
  await expect(
    page.getByRole("button", { name: BUTTON_NAMES.respin }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: BUTTON_NAMES.pull }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: BUTTON_NAMES.newRound }),
  ).toBeVisible();
});

test("new round returns the reels to placeholders", async ({ page }) => {
  await page.goto("/");
  await pull(page);

  await page.getByRole("button", { name: BUTTON_NAMES.newRound }).click();
  await page.getByRole("button", { name: CLEAR }).click();

  for (const reel of REEL_KEYS) {
    await expect(page.getByTestId(TEST_IDS.reelName(reel))).toHaveCount(0);
    await expect(
      page.getByTestId(TEST_IDS.reel(reel)).getByText("?", { exact: true }),
    ).toBeVisible();
    await expect(page.getByTestId(TEST_IDS.reel(reel))).toHaveAttribute(
      "aria-label",
      REEL_LABELS[reel],
    );
  }
  await expect(page.getByTestId(TEST_IDS.status)).toHaveText("");
  await expect(
    page.getByRole("button", { name: BUTTON_NAMES.pull }),
  ).toBeEnabled();
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("pull still lands with reduced motion", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: BUTTON_NAMES.pull }).click();

    // No scrolling strip under reduced motion, and the names land quickly.
    await expect(page.getByTestId("reel-strip")).toHaveCount(0);
    for (const reel of REEL_KEYS) {
      await expect(page.getByTestId(TEST_IDS.reelName(reel))).toHaveText(/\S/, {
        timeout: 1_500,
      });
    }
    await expect(page.getByTestId("reel-strip")).toHaveCount(0);
    await expect(page.getByTestId(TEST_IDS.respinsLeft)).toHaveText(
      "2 re-spins left",
    );
  });
});

test.describe("phone viewport", () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test("pull lands and the page does not scroll horizontally", async ({
    page,
  }) => {
    await page.goto("/");
    await pull(page);

    const viewportWidth = 375;
    for (const reel of REEL_KEYS) {
      const wrapper = page.getByTestId(TEST_IDS.reel(reel));
      await expect(wrapper).toBeVisible();
      const box = await wrapper.boundingBox();
      expect(box).not.toBeNull();
      if (box) {
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(viewportWidth);
      }
    }

    const fitsWidth = await page.evaluate(
      () =>
        document.documentElement.scrollWidth <=
        document.documentElement.clientWidth,
    );
    expect(fitsWidth).toBe(true);
  });
});

/** Holds back the server action so the waiting state can be observed. */
async function delaySpins(page: Page, ms = 2_000) {
  await page.route("**/*", async (route) => {
    if (route.request().method() === "POST") {
      await new Promise((resolve) => setTimeout(resolve, ms));
    }
    await route.continue();
  });
}

/** Shorter than the delay, so these can only pass before the server answers. */
const INSTANT = { timeout: 1_000 };

test("reels scroll before the server answers, on a pull and a re-spin", async ({
  page,
}) => {
  await delaySpins(page);
  await page.goto("/");
  const waiting = page.getByTestId("reel-waiting");

  await page.getByRole("button", { name: BUTTON_NAMES.pull }).click();
  await expect(waiting).toHaveCount(3, INSTANT);
  await expect(waiting.first()).toBeVisible(INSTANT);
  await expect(page.getByTestId("reel-strip")).toHaveCount(0);
  await expectLanded(page);
  await expect(waiting).toHaveCount(0);

  await page.getByRole("button", { name: BUTTON_NAMES.respin }).click();
  await expect(waiting).toHaveCount(3, INSTANT);
  await expect(waiting.first()).toBeVisible(INSTANT);
  for (const reel of REEL_KEYS) {
    await expect(page.getByTestId(TEST_IDS.reelName(reel))).toHaveCount(0);
  }
  await expectLanded(page);
});

test("a locked reel does not scroll while waiting", async ({ page }) => {
  await page.goto("/");
  await pull(page);
  const produceBefore = await reelName(page, "produce");
  await page
    .getByRole("button", { name: BUTTON_NAMES.lock("produce") })
    .click();

  await delaySpins(page);
  await page.getByRole("button", { name: BUTTON_NAMES.respin }).click();

  await expect(page.getByTestId("reel-waiting")).toHaveCount(2, INSTANT);
  await expect(
    page.getByTestId(TEST_IDS.reel("produce")).getByTestId("reel-waiting"),
  ).toHaveCount(0);
  expect(await reelName(page, "produce")).toBe(produceBefore);
  await expectLanded(page);
});

test.describe("waiting with reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("shows placeholders instead of scrolling", async ({ page }) => {
    await page.goto("/");
    await pull(page);
    await delaySpins(page);
    await page.getByRole("button", { name: BUTTON_NAMES.respin }).click();

    for (const reel of REEL_KEYS) {
      await expect(
        page.getByTestId(TEST_IDS.reel(reel)).getByText("?", { exact: true }),
      ).toBeVisible(INSTANT);
    }
    await expect(page.getByTestId("reel-waiting")).toHaveCount(0);
    await expectLanded(page);
  });
});

for (const height of [667, 600]) {
  test.describe(`phone viewport 375x${height}`, () => {
    test.use({ viewport: { width: 375, height } });

    test("machine, lever and button fit, and the button stays put", async ({
      page,
    }) => {
      await page.goto("/");
      const idle = page.getByRole("button", { name: BUTTON_NAMES.pull });
      await expect(idle).toBeInViewport({ ratio: 1 });
      await expect(page.getByRole("list")).toBeInViewport({ ratio: 1 });
      await expect(page.getByTestId("lever")).toBeInViewport({ ratio: 1 });
      const before = await idle.boundingBox();

      await pull(page);

      const landed = page.getByRole("button", { name: BUTTON_NAMES.respin });
      await expect(landed).toBeInViewport({ ratio: 1 });
      expect((await landed.boundingBox())?.y).toBe(before?.y);
      expect(await page.evaluate(() => window.scrollY)).toBe(0);
    });
  });
}

for (const width of [320, 360, 375, 1280]) {
  test(`title, machine and button share one centre line at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/");
    const centre = async (target: Locator) => {
      const box = await target.boundingBox();
      if (!box) throw new Error("not rendered");
      return box.x + box.width / 2;
    };
    const machine = await centre(page.getByRole("list"));
    const title = page.getByRole("heading", { name: "Grocery Slots" });
    const button = page.getByRole("button", { name: BUTTON_NAMES.pull });
    expect(Math.abs((await centre(title)) - machine)).toBeLessThanOrEqual(1);
    expect(Math.abs((await centre(button)) - machine)).toBeLessThanOrEqual(1);
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <=
          document.documentElement.clientWidth,
      ),
    ).toBe(true);
  });
}

test.describe("touch lever", () => {
  // Short enough that the page can scroll, so a stolen or leaked swipe would show.
  test.use({
    viewport: { width: 375, height: 480 },
    hasTouch: true,
    isMobile: true,
  });

  /** A real finger: CDP touches go through the browser's own scrolling and pointer events. */
  async function swipe(page: Page, from: { x: number; y: number }, dy: number) {
    const cdp = await page.context().newCDPSession(page);
    const touch = (type: "touchStart" | "touchMove" | "touchEnd", y?: number) =>
      cdp.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: y === undefined ? [] : [{ x: from.x, y }],
      });
    await touch("touchStart", from.y);
    for (let step = 1; step <= 10; step++) {
      await touch("touchMove", from.y + (dy * step) / 10);
    }
    await touch("touchEnd");
    await cdp.detach();
  }

  /** Pulls the lever's ball down by a share of its travel (1 is all the way). */
  async function pullLever(page: Page, share: number) {
    const box = await page.getByTestId("lever").boundingBox();
    if (!box) throw new Error("no lever");
    const unit = box.width / LEVER.width;
    const ball = {
      x: box.x + LEVER.ballX * unit,
      y: box.y + LEVER.restY * unit,
    };
    await swipe(page, ball, (LEVER.endY - LEVER.restY) * unit * share);
  }

  const scrollY = (page: Page) => page.evaluate(() => window.scrollY);

  const names = async (page: Page) =>
    Promise.all(REEL_KEYS.map((reel) => reelName(page, reel)));

  test("a full pull lands three ingredients without scrolling the page", async ({
    page,
  }) => {
    await page.goto("/");
    await page.evaluate(() => window.scrollTo(0, 30));
    const before = await scrollY(page);
    expect(before).toBeGreaterThan(0);

    await pullLever(page, 1);

    await expectLanded(page);
    await expect(page.getByTestId(TEST_IDS.respinsLeft)).toHaveText(
      "2 re-spins left",
    );
    expect(await scrollY(page)).toBe(before);

    // The same swipe beside the lever still scrolls.
    await swipe(page, { x: 30, y: 100 }, 200);
    await expect.poll(() => scrollY(page)).toBeLessThan(before);
  });

  test("a half pull does nothing", async ({ page }) => {
    await delaySpins(page);
    await page.goto("/");
    await pullLever(page, 0.5);

    // A spin would say so at once, and keep saying so while the answer is held back.
    await page.waitForTimeout(500);
    await expect(page.getByTestId(TEST_IDS.status)).toHaveText("");
  });

  test("a lever re-spin keeps a locked reel, and stops at none left", async ({
    page,
  }) => {
    await page.goto("/");
    await pull(page);
    const produce = await reelName(page, "produce");
    await page
      .getByRole("button", { name: BUTTON_NAMES.lock("produce") })
      .click();

    for (const left of ["1 re-spin left", "0 re-spins left"]) {
      await pullLever(page, 1);
      await expect(page.getByTestId(TEST_IDS.status)).toHaveText("Spinning…");
      await expectLanded(page);
      await expect(page.getByTestId(TEST_IDS.respinsLeft)).toHaveText(left);
      expect(await reelName(page, "produce")).toBe(produce);
    }

    const final = await names(page);
    await pullLever(page, 1);
    await page.waitForTimeout(500);
    expect(await names(page)).toEqual(final);
    await expect(page.getByTestId(TEST_IDS.status)).toContainText("Cook with");
  });

  test("the lever adds no second Pull the lever button", async ({ page }) => {
    await page.goto("/");
    await expect(
      page.getByRole("button", { name: BUTTON_NAMES.pull }),
    ).toHaveCount(1);
    await expect(
      page.getByTestId("lever").getByRole("button", { includeHidden: true }),
    ).toHaveCount(0);
  });
});

test("the main button keeps keyboard focus through every spin", async ({
  page,
}) => {
  await page.goto("/");
  // Its name changes as the round goes on; it is the only aria-disabled button.
  const main = page.locator("button[aria-disabled]");
  await main.focus();

  for (const left of ["2 re-spins left", "1 re-spin left", "0 re-spins left"]) {
    await page.keyboard.press("Enter");
    await expect(main).toHaveAttribute("aria-disabled", "true");
    await expect(main).toBeFocused();
    // A second press while spinning must not queue another spin.
    await page.keyboard.press("Enter");
    await expectLanded(page);
    await expect(page.getByTestId(TEST_IDS.respinsLeft)).toHaveText(left);
    await expect(main).toBeFocused();
  }
});

test("clearing a round takes two taps, also once no re-spins remain", async ({
  page,
}) => {
  await page.goto("/");
  await pull(page);
  const button = (name: string) => page.getByRole("button", { name });
  const names = page.getByTestId(TEST_IDS.reelName("produce"));

  // The link under Re-spin.
  await button(BUTTON_NAMES.newRound).click();
  await expect(names).toHaveCount(1);
  await expect(button(CLEAR)).toBeVisible();
  // Left alone, it disarms.
  await expect(button(BUTTON_NAMES.newRound)).toBeVisible({ timeout: 6_000 });

  await respin(page);
  await respin(page);
  // The main button.
  await button(BUTTON_NAMES.newRound).click();
  await expect(names).toHaveCount(1);
  await button(CLEAR).click();
  await expect(names).toHaveCount(0);
  await expect(button(BUTTON_NAMES.pull)).toBeEnabled();
});

test("a refresh keeps the ingredients, locks and re-spins", async ({
  page,
}) => {
  await page.goto("/");
  await pull(page);
  await page
    .getByRole("button", { name: BUTTON_NAMES.lock("protein") })
    .click();
  await respin(page);
  const names = () =>
    Promise.all(REEL_KEYS.map((reel) => reelName(page, reel)));
  const before = await names();

  await page.reload();

  await expectLanded(page);
  expect(await names()).toEqual(before);
  await expect(
    page.getByRole("button", { name: BUTTON_NAMES.unlock("protein") }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTestId(TEST_IDS.respinsLeft)).toHaveText(
    "1 re-spin left",
  );

  // No strip was saved: the neighbours must still differ from the result.
  for (const [i, reel] of REEL_KEYS.entries()) {
    const shown = await page
      .getByTestId(TEST_IDS.reel(reel))
      .locator(".line-clamp-2")
      .allInnerTexts();
    expect(shown.filter((name) => name === before[i])).toHaveLength(1);
    expect(new Set(shown).size).toBeGreaterThan(2);
  }
});

/** Every ingredient name in the database seed. */
const SEED_NAMES = [
  ...readFileSync("supabase/seed.sql", "utf8").matchAll(
    /^\s*\('((?:[^']|'')+)', '(?:produce|protein|pantry|wildcard)'/gm,
  ),
].map((match) => match[1].replaceAll("''", "'"));

for (const width of [320, 360, 375, 390]) {
  test(`no ingredient name breaks mid-word at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 700 });
    await page.goto("/");
    await pull(page);
    // Guards the pattern above: no names found would pass for the wrong reason.
    expect(SEED_NAMES.length).toBeGreaterThan(100);

    for (const reel of REEL_KEYS) {
      const problems = await page
        .getByTestId(TEST_IDS.reelName(reel))
        .evaluate((label, seed) => {
          const size = Number.parseFloat(getComputedStyle(label).fontSize);
          if (size < 11) return [`font ${size}px`];
          const context = document.createElement("canvas").getContext("2d");
          if (!context) return ["no canvas"];
          context.font = getComputedStyle(label).font;
          const room =
            label.clientWidth -
            2 * Number.parseFloat(getComputedStyle(label).paddingLeft);
          return seed.flatMap((name) => {
            label.textContent = name;
            // A word wider than the label would be split; a third line is cut off.
            const split = name
              .split(/[ -]/)
              .some((w) => context.measureText(w).width > room);
            const clipped = label.scrollHeight > label.clientHeight + 1;
            return split || clipped ? [name] : [];
          });
        }, SEED_NAMES);
      expect(problems).toEqual([]);
    }
  });
}
