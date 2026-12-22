"use server";

import { pickReels } from "@/lib/spin/pick";
import { loadPool } from "@/lib/spin/pool";
import {
  activeRound,
  ROUND_COLUMNS,
  type Round,
  type RoundResponse,
} from "@/lib/spin/round";
import { type LockedIds, MAX_RESPINS } from "@/lib/spin/types";
import { createClient } from "@/lib/supabase/server";

const FAILED: RoundResponse = {
  ok: false,
  error: "Something went wrong. Try again.",
};

/** The signed-in cook's kitchen and its latest round. RLS limits both to members. */
async function loadRound() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: membership } = await supabase
    .from("kitchen_members")
    .select("kitchen_id")
    .eq("user_id", user.id)
    .order("joined_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!membership) return null;
  const kitchenId = membership.kitchen_id as string;

  const { data, error } = await supabase
    .from("rounds")
    .select(ROUND_COLUMNS)
    .eq("kitchen_id", kitchenId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) return null;

  return { supabase, kitchenId, round: activeRound(data as Round | null) };
}

/** Pulls for a new round, or re-spins the unlocked reels of the current one. */
export async function spinRound(): Promise<RoundResponse> {
  const loaded = await loadRound();
  const pool = loaded && (await loadPool());
  if (!loaded || !pool) return FAILED;
  const { supabase, kitchenId, round } = loaded;

  const keep = (i: number) =>
    round?.locked_reels[i] ? round.ingredient_ids[i] : null;
  const locked: LockedIds = [keep(0), keep(1), keep(2)];
  if (round && (round.respins_left <= 0 || round.locked_reels.every(Boolean))) {
    return { ok: true, round };
  }
  const ids = pickReels(pool, locked).map((reel) => reel.ingredient.id);

  if (!round) {
    const { data, error } = await supabase
      .from("rounds")
      .insert({
        kitchen_id: kitchenId,
        ingredient_ids: ids,
        respins_left: MAX_RESPINS,
      })
      .select(ROUND_COLUMNS)
      .single();
    return error ? FAILED : { ok: true, round: data as Round };
  }

  // Matching the old count means two simultaneous re-spins only spend one.
  const { data, error } = await supabase
    .from("rounds")
    .update({ ingredient_ids: ids, respins_left: round.respins_left - 1 })
    .eq("id", round.id)
    .eq("respins_left", round.respins_left)
    .select(ROUND_COLUMNS)
    .maybeSingle();
  if (error) return FAILED;
  if (data) return { ok: true, round: data as Round };
  return { ok: true, round: (await loadRound())?.round ?? null };
}

export async function lockReel(
  index: number,
  value: boolean,
): Promise<RoundResponse> {
  if (![0, 1, 2].includes(index) || typeof value !== "boolean") return FAILED;
  const loaded = await loadRound();
  if (!loaded?.round) return FAILED;
  const { supabase, round } = loaded;

  const locks = round.locked_reels.map((old, i) => (i === index ? value : old));
  const { data, error } = await supabase
    .from("rounds")
    .update({ locked_reels: locks })
    .eq("id", round.id)
    .select(ROUND_COLUMNS)
    .single();
  return error ? FAILED : { ok: true, round: data as Round };
}

/** Clears the table for both cooks. */
export async function endRound(): Promise<RoundResponse> {
  const loaded = await loadRound();
  if (!loaded) return FAILED;
  const { supabase, round } = loaded;
  if (!round) return { ok: true, round: null };

  const { error } = await supabase
    .from("rounds")
    .update({ status: "done" })
    .eq("id", round.id);
  return error ? FAILED : { ok: true, round: null };
}
