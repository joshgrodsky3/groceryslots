import { afterEach, describe, expect, it, vi } from "vitest";
import { FIXTURE_POOL } from "@/lib/spin/fixture";
import { type GameState, initialGameState } from "@/lib/spin/game";
import {
  clearRound,
  loadRound,
  ROUND_STORAGE_KEY,
  saveRound,
} from "@/lib/spin/round-storage";
import type { ReelKey, ReelResult } from "@/lib/spin/types";

/** In-memory localStorage stand-in. */
function makeStorage() {
  const map = new Map<string, string>();
  return {
    map,
    getItem: vi.fn((key: string) => map.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => {
      map.set(key, value);
    }),
    removeItem: vi.fn((key: string) => {
      map.delete(key);
    }),
  };
}

function result(reel: ReelKey, id: number): ReelResult {
  const ingredient = FIXTURE_POOL.find((item) => item.id === id);
  if (!ingredient) throw new Error(`No fixture ingredient ${id}`);
  return { reel, ingredient, strip: [FIXTURE_POOL[0]] };
}

const STATE: GameState = {
  ...initialGameState,
  phase: "landed",
  reels: [result("produce", 1), result("protein", 5), result("wildcard", 9)],
  locked: [false, true, false],
  respinsLeft: 1,
  seen: [[2, 1], [5], [11, 9]],
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("saveRound and loadRound", () => {
  it("round-trips the round without the strips", () => {
    const storage = makeStorage();
    vi.stubGlobal("localStorage", storage);

    saveRound(STATE);

    expect(storage.map.get(ROUND_STORAGE_KEY)).not.toContain("strip");
    expect(loadRound()).toEqual({
      reels: STATE.reels.map((reel) => ({ ...reel, strip: [] })),
      locked: [false, true, false],
      respinsLeft: 1,
      seen: [[2, 1], [5], [11, 9]],
    });
  });

  it("leaves an earlier save alone when there are no results yet", () => {
    const storage = makeStorage();
    vi.stubGlobal("localStorage", storage);
    saveRound(STATE);

    saveRound(initialGameState);

    expect(loadRound()).not.toBeNull();
  });

  it("forgets the round after clearRound", () => {
    vi.stubGlobal("localStorage", makeStorage());
    saveRound(STATE);

    clearRound();

    expect(loadRound()).toBeNull();
  });

  it("does nothing without localStorage", () => {
    expect(() => {
      saveRound(STATE);
      clearRound();
    }).not.toThrow();
    expect(loadRound()).toBeNull();
  });

  it("stays usable when localStorage throws", () => {
    const fail = () => {
      throw new Error("denied");
    };
    vi.stubGlobal("localStorage", {
      getItem: fail,
      setItem: fail,
      removeItem: fail,
    });

    expect(() => {
      saveRound(STATE);
      clearRound();
    }).not.toThrow();
    expect(loadRound()).toBeNull();
  });
});

/** The stored JSON, loosely typed so a test can break any part of it. */
type Saved = {
  version: number;
  reels: { reel: string; ingredient: Record<string, unknown> }[];
  locked: unknown[];
  respinsLeft: number;
  seen: unknown[];
};

describe("loadRound with untrusted storage", () => {
  /** Saves a good round, lets the test damage the parsed copy, then loads it. */
  function loadTampered(tamper: (saved: Saved) => void) {
    const storage = makeStorage();
    vi.stubGlobal("localStorage", storage);
    saveRound(STATE);
    const saved = JSON.parse(storage.map.get(ROUND_STORAGE_KEY) ?? "");
    tamper(saved);
    storage.map.set(ROUND_STORAGE_KEY, JSON.stringify(saved));
    return loadRound();
  }

  it.each([
    "not json",
    "null",
    "42",
    '"round"',
    "[]",
    "{}",
  ])("rejects %s", (stored) => {
    const storage = makeStorage();
    storage.map.set(ROUND_STORAGE_KEY, stored);
    vi.stubGlobal("localStorage", storage);

    expect(loadRound()).toBeNull();
  });

  it.each<[string, (saved: Saved) => void]>([
    ["another version", (s) => (s.version = 2)],
    ["two reels", (s) => s.reels.pop()],
    ["reels out of order", (s) => s.reels.reverse()],
    ["a null reel", (s) => Object.assign(s.reels, [null])],
    [
      "no ingredient",
      (s) => Object.assign(s.reels[0], { ingredient: undefined }),
    ],
    ["string id", (s) => (s.reels[0].ingredient.id = "1")],
    ["zero id", (s) => (s.reels[0].ingredient.id = 0)],
    ["numeric name", (s) => (s.reels[0].ingredient.name = 7)],
    ["missing aisle", (s) => delete s.reels[0].ingredient.aisle],
    ["wrong category", (s) => (s.reels[0].ingredient.category = "protein")],
    ["difficulty 0", (s) => (s.reels[0].ingredient.difficulty = 0)],
    ["difficulty 6", (s) => (s.reels[0].ingredient.difficulty = 6)],
    ["bad price band", (s) => (s.reels[0].ingredient.price_band = "free")],
    ["numeric emoji", (s) => (s.reels[0].ingredient.emoji = 1)],
    ["two locks", (s) => s.locked.pop()],
    ["string lock", (s) => (s.locked[0] = "true")],
    ["negative re-spins", (s) => (s.respinsLeft = -1)],
    ["too many re-spins", (s) => (s.respinsLeft = 3)],
    ["fractional re-spins", (s) => (s.respinsLeft = 0.5)],
    ["no seen", (s) => Object.assign(s, { seen: undefined })],
    ["two seen lists", (s) => s.seen.pop()],
    ["seen not a list", (s) => (s.seen[0] = 1)],
    ["bad seen id", (s) => (s.seen[0] = [-1])],
    ["too long a seen list", (s) => (s.seen[0] = Array(11).fill(1))],
  ])("rejects %s", (_label, tamper) => {
    expect(loadTampered(tamper)).toBeNull();
  });

  it("accepts a null emoji and drops unknown fields", () => {
    const round = loadTampered((s) => {
      s.reels[0].ingredient.emoji = null;
      s.reels[0].ingredient.extra = "x";
    });

    expect(round?.reels[0].ingredient.emoji).toBeNull();
    expect(round?.reels[0].ingredient).not.toHaveProperty("extra");
  });
});
