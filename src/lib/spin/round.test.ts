import { describe, expect, it } from "vitest";
import { canToggleLock, isVoting, type Round, wasKept } from "@/lib/spin/round";

const round = (over: Partial<Round> = {}): Round => ({
  id: "r",
  ingredient_ids: [1, 2, 3],
  locked_reels: [false, false, false],
  locked_by: [null, null, null],
  locked_at: [null, null, null],
  respins_left: 2,
  status: "spinning",
  votes: {},
  started_at: null,
  timer_minutes: 60,
  ...over,
});

describe("isVoting", () => {
  it("closes after the final roll or a keep", () => {
    expect(isVoting(round())).toBe(true);
    expect(isVoting(round({ respins_left: 0 }))).toBe(false);
    expect(isVoting(round({ status: "cooking" }))).toBe(false);
  });
});

describe("canToggleLock", () => {
  it("lets you move your lock before the next roll", () => {
    const locked = round({
      locked_by: ["a", null, null],
      locked_at: [2, null, null],
    });
    expect(canToggleLock(locked, "a", 0)).toBe(true);
    expect(canToggleLock(locked, "a", 1)).toBe(true);
    expect(canToggleLock(locked, "b", 0)).toBe(false);
  });

  it("spends the lock once it has been through a re-roll", () => {
    const later = round({
      respins_left: 1,
      locked_by: ["a", null, null],
      locked_at: [2, null, null],
    });
    expect(canToggleLock(later, "a", 0)).toBe(false);
    expect(canToggleLock(later, "a", 1)).toBe(false);
    expect(canToggleLock(later, "b", 1)).toBe(true);
  });

  it("stops after you vote", () => {
    expect(canToggleLock(round({ votes: { a: "keep" } }), "a", 1)).toBe(false);
  });
});

describe("wasKept", () => {
  it("counts finished rounds, not scrapped ones", () => {
    const done = (over: Partial<Round>) => round({ status: "done", ...over });
    expect(wasKept(done({ respins_left: 0 }), 2)).toBe(true);
    expect(wasKept(done({ votes: { a: "keep", b: "reroll" } }), 2)).toBe(true);
    expect(wasKept(done({ votes: { a: "keep" } }), 2)).toBe(false);
    expect(wasKept(done({}), 2)).toBe(false);
    expect(wasKept(round({ respins_left: 0 }), 2)).toBe(false);
  });
});
