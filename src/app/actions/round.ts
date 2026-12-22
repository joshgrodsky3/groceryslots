"use server";

import { pickReels } from "@/lib/spin/pick";
import { loadPool } from "@/lib/spin/pool";
import {
  activeRound,
  isVoting,
  ROUND_COLUMNS,
  type Round,
  type RoundResponse,
  type Vote,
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

/** Pulls for a new round. Later rolls happen by vote. */
export async function spinRound(): Promise<RoundResponse> {
  const loaded = await loadRound();
  const pool = loaded && (await loadPool());
  if (!loaded || !pool) return FAILED;
  const { supabase, kitchenId, round } = loaded;
  if (round) return { ok: true, round };

  const ids = pickReels(pool, [null, null, null]).map((r) => r.ingredient.id);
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

export async function lockReel(
  index: number,
  value: boolean,
): Promise<RoundResponse> {
  if (![0, 1, 2].includes(index) || typeof value !== "boolean") return FAILED;
  const loaded = await loadRound();
  if (!loaded?.round) return FAILED;
  const { supabase, round } = loaded;

  const { data, error } = await supabase.rpc("set_round_lock", {
    p_round: round.id,
    p_reel: index,
    p_locked: value,
  });
  return error ? FAILED : { ok: true, round: data as Round };
}

/** Records your vote, and rolls again if that made it unanimous. */
export async function castVote(vote: Vote): Promise<RoundResponse> {
  if (vote !== "keep" && vote !== "reroll") return FAILED;
  const loaded = await loadRound();
  if (!loaded?.round) return FAILED;
  const { supabase, round } = loaded;

  const cast = await supabase.rpc("cast_round_vote", {
    p_round: round.id,
    p_vote: vote,
  });
  if (cast.error) return FAILED;
  const voted = cast.data as Round;
  if (
    !isVoting(voted) ||
    Object.values(voted.votes).some((v) => v !== "reroll")
  ) {
    return { ok: true, round: voted };
  }

  const pool = await loadPool();
  if (!pool) return FAILED;
  const keep = (i: number) =>
    voted.locked_by[i] ? voted.ingredient_ids[i] : null;
  const locked: LockedIds = [keep(0), keep(1), keep(2)];
  // The database only applies these if every cook voted to re-roll.
  const { data, error } = await supabase.rpc("apply_reroll", {
    p_round: voted.id,
    p_ids: pickReels(pool, locked).map((r) => r.ingredient.id),
    p_respins: voted.respins_left,
  });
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
