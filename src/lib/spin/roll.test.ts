import { describe, expect, it } from "vitest";
import { landingTicks, type Ticks, waitingTicks } from "@/lib/spin/roll";

const SPIN_MS = [3000, 4000, 5000];

function all(ticks: Ticks) {
  const found = [];
  for (let n = 0; ; n++) {
    const tick = ticks(n);
    if (!tick) return found;
    found.push(tick);
  }
}

describe("landingTicks", () => {
  it("ticks once per symbol, in order, and ends before each reel settles", () => {
    const ticks = all(landingTicks([0, 1, 2], SPIN_MS, true));
    expect(ticks.map((t) => t.at)).toEqual(
      ticks.map((t) => t.at).sort((a, b) => a - b),
    );
    for (const reel of [0, 1, 2]) {
      const own = ticks.filter((t) => t.reel === reel);
      expect(own).toHaveLength(Math.round(SPIN_MS[reel] / 1500) * 12);
      expect(own[own.length - 1].at).toBeCloseTo(
        (0.88 * SPIN_MS[reel]) / 1000,
        2,
      );
    }
  });

  it("slows down as a reel settles", () => {
    const at = all(landingTicks([0], SPIN_MS, true)).map((t) => t.at);
    const first = at[1] - at[0];
    const last = at[at.length - 1] - at[at.length - 2];
    expect(last).toBeGreaterThan(first * 3);
  });

  it("leaves out locked reels", () => {
    const ticks = all(landingTicks([2], SPIN_MS, false));
    expect(new Set(ticks.map((t) => t.reel))).toEqual(new Set([2]));
  });
});

describe("waitingTicks", () => {
  it("keeps a steady beat shared between the turning reels", () => {
    const ticks = waitingTicks([0, 2], SPIN_MS);
    const [a, b, c, far] = [ticks(0), ticks(1), ticks(2), ticks(5000)];
    expect([a?.reel, b?.reel, c?.reel]).toEqual([0, 2, 0]);
    expect((b?.at ?? 0) - (a?.at ?? 0)).toBeCloseTo(
      (c?.at ?? 0) - (b?.at ?? 0),
    );
    expect(far).toBeDefined();
  });

  it("is silent when nothing turns", () => {
    expect(waitingTicks([], SPIN_MS)(0)).toBeUndefined();
  });
});
