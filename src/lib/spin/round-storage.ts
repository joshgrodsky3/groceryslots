import type { GameState, SavedRound } from "@/lib/spin/game";
import {
  type AvoidIds,
  type Ingredient,
  MAX_AVOID,
  MAX_RESPINS,
  REEL_CATEGORIES,
  REEL_KEYS,
  type ReelKey,
  type ReelResult,
} from "@/lib/spin/types";

/** localStorage key holding the round in progress. */
export const ROUND_STORAGE_KEY = "grocery-slots:round";

/** Bump when the saved shape changes, so older saves are dropped. */
const VERSION = 1;

const PRICE_BANDS: readonly unknown[] = ["cheap", "mid", "splurge"];

/** Saves the round on the table; does nothing until every reel has a result. */
export function saveRound(state: GameState): void {
  const { reels, locked, respinsLeft, seen } = state;
  if (reels.some((reel) => reel === null)) return;
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(
        ROUND_STORAGE_KEY,
        JSON.stringify({
          version: VERSION,
          // Strips are only needed to animate, so they are not kept.
          reels: reels.map((result) => ({
            reel: result?.reel,
            ingredient: result?.ingredient,
          })),
          locked,
          respinsLeft,
          seen,
        }),
      );
    }
  } catch {
    // Storage blocked or full: the round just won't survive a refresh.
  }
}

export function clearRound(): void {
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.removeItem(ROUND_STORAGE_KEY);
    }
  } catch {
    // Storage blocked: nothing could have been saved either.
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isTriple(value: unknown): value is [unknown, unknown, unknown] {
  return Array.isArray(value) && value.length === 3;
}

function isIntegerIn(
  value: unknown,
  min: number,
  max: number,
): value is number {
  return (
    typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value >= min &&
    value <= max
  );
}

function isId(value: unknown): value is number {
  return isIntegerIn(value, 1, Number.MAX_SAFE_INTEGER);
}

function parseIngredient(value: unknown, reel: ReelKey): Ingredient | null {
  if (!isRecord(value)) return null;
  const { id, name, category, aisle, difficulty, emoji, price_band } = value;
  const allowed: readonly unknown[] = REEL_CATEGORIES[reel];
  if (
    !isId(id) ||
    typeof name !== "string" ||
    !allowed.includes(category) ||
    typeof aisle !== "string" ||
    !isIntegerIn(difficulty, 1, 5) ||
    !(typeof emoji === "string" || emoji === null) ||
    !PRICE_BANDS.includes(price_band)
  ) {
    return null;
  }
  return {
    id,
    name,
    category: category as Ingredient["category"],
    aisle,
    difficulty,
    emoji,
    price_band: price_band as Ingredient["price_band"],
  };
}

function parseReel(value: unknown, reel: ReelKey): ReelResult | null {
  if (!isRecord(value) || value.reel !== reel) return null;
  const ingredient = parseIngredient(value.ingredient, reel);
  return ingredient ? { reel, ingredient, strip: [] } : null;
}

function parseSeen(value: unknown): AvoidIds | null {
  if (!isTriple(value)) return null;
  const valid = value.every(
    (ids) => Array.isArray(ids) && ids.length <= MAX_AVOID && ids.every(isId),
  );
  return valid ? (value as AvoidIds) : null;
}

function parseRound(value: unknown): SavedRound | null {
  if (!isRecord(value) || value.version !== VERSION) return null;
  const { reels, locked, respinsLeft } = value;
  if (!isTriple(reels) || !isTriple(locked)) return null;
  if (!locked.every((flag) => typeof flag === "boolean")) return null;
  if (!isIntegerIn(respinsLeft, 0, MAX_RESPINS)) return null;
  const produce = parseReel(reels[0], REEL_KEYS[0]);
  const protein = parseReel(reels[1], REEL_KEYS[1]);
  const wildcard = parseReel(reels[2], REEL_KEYS[2]);
  const seen = parseSeen(value.seen);
  if (!produce || !protein || !wildcard || !seen) return null;
  return {
    reels: [produce, protein, wildcard],
    locked: locked as SavedRound["locked"],
    respinsLeft,
    seen,
  };
}

/** The saved round, or null if there is none or it cannot be trusted. */
export function loadRound(): SavedRound | null {
  try {
    if (typeof localStorage === "undefined") return null;
    const stored = localStorage.getItem(ROUND_STORAGE_KEY);
    return stored === null ? null : parseRound(JSON.parse(stored));
  } catch {
    // Storage blocked or not JSON: start a fresh round.
    return null;
  }
}
