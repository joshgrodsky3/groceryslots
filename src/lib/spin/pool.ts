import type { Ingredient } from "@/lib/spin/types";
import { createPublicClient } from "@/lib/supabase/public";

/** How long a loaded ingredient pool is reused before querying again. */
const POOL_TTL_MS = 5 * 60 * 1000;

/** Module-level cache of the database pool. Never used in fixture mode. */
let poolCache: { pool: Ingredient[]; expiresAt: number } | null = null;

export async function loadPool(): Promise<Ingredient[] | null> {
  const cached = poolCache;
  if (cached && Date.now() < cached.expiresAt) {
    return cached.pool;
  }

  const { data, error } = await createPublicClient()
    .from("ingredients")
    .select("id, name, category, aisle, difficulty, emoji, price_band");
  if (error || !data || data.length === 0) {
    // The player sees a friendly message, so the cause has to be findable here.
    console.error(
      "[ingredients] load failed:",
      error ? `${error.code ?? ""} ${error.message}`.trim() : "table is empty",
    );
    return null;
  }

  const pool = data as Ingredient[];
  poolCache = { pool, expiresAt: Date.now() + POOL_TTL_MS };
  return pool;
}
