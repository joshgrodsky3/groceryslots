"use server";

import { FIXTURE_POOL } from "@/lib/spin/fixture";
import { pickReels } from "@/lib/spin/pick";
import { loadPool } from "@/lib/spin/pool";
import {
  type AvoidIds,
  type Ingredient,
  type LockedIds,
  MAX_AVOID,
  type SpinRequest,
  type SpinResponse,
} from "@/lib/spin/types";

const INVALID = "Invalid spin request.";
const NOT_CONNECTED = "The ingredient database isn't connected yet.";
const LOAD_FAILED = "Couldn't load ingredients. Try again.";

function isId(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

function isLockedId(value: unknown): value is number | null {
  return value === null || isId(value);
}

function parseLocked(request: unknown): LockedIds | null {
  if (typeof request !== "object" || request === null) return null;
  const locked = (request as { locked?: unknown }).locked;
  if (!Array.isArray(locked) || locked.length !== 3) return null;
  if (!locked.every(isLockedId)) return null;
  return [locked[0], locked[1], locked[2]];
}

function isAvoidList(value: unknown): value is number[] {
  // Array.from turns holes into undefined, which `every` alone would skip.
  return (
    Array.isArray(value) &&
    value.length <= MAX_AVOID &&
    Array.from(value).every(isId)
  );
}

/** Call only after parseLocked has shown that the request is an object. */
function parseAvoid(request: unknown): AvoidIds | null {
  const avoid = (request as { avoid?: unknown }).avoid;
  if (avoid === undefined) return [[], [], []];
  if (!Array.isArray(avoid) || avoid.length !== 3) return null;
  const [produce, protein, wildcard] = avoid;
  if (!isAvoidList(produce)) return null;
  if (!isAvoidList(protein)) return null;
  if (!isAvoidList(wildcard)) return null;
  return [produce, protein, wildcard];
}

export async function spin(request: SpinRequest): Promise<SpinResponse> {
  const locked = parseLocked(request);
  if (!locked) {
    return { ok: false, error: INVALID };
  }
  const avoid = parseAvoid(request);
  if (!avoid) {
    return { ok: false, error: INVALID };
  }

  try {
    let pool: Ingredient[] | null;
    if (process.env.SPIN_FIXTURE === "1") {
      pool = FIXTURE_POOL;
    } else {
      pool = await loadPool();
      if (!pool) {
        return { ok: false, error: LOAD_FAILED };
      }
    }

    return { ok: true, reels: pickReels(pool, locked, Math.random, avoid) };
  } catch (error) {
    console.error("[spin] failed:", error);
    if (error instanceof Error && error.message.startsWith("Missing ")) {
      return { ok: false, error: NOT_CONNECTED };
    }
    return { ok: false, error: LOAD_FAILED };
  }
}
