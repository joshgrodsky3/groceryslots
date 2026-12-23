"use server";

import {
  activeRound,
  ROUND_COLUMNS,
  type Round,
  type RoundResponse,
  type Vote,
} from "@/lib/spin/round";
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
  if (!loaded) return FAILED;
  const { supabase, kitchenId, round } = loaded;
  if (round) return { ok: true, round };

  // The database picks, and hands back your partner's round if they pulled first.
  const { data, error } = await supabase.rpc("start_round", {
    p_kitchen: kitchenId,
  });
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

/** Records your vote. The database rolls again if that made it unanimous. */
export async function castVote(vote: Vote): Promise<RoundResponse> {
  if (vote !== "keep" && vote !== "reroll") return FAILED;
  const loaded = await loadRound();
  if (!loaded?.round) return FAILED;
  const { supabase, round } = loaded;

  const { data, error } = await supabase.rpc("cast_round_vote", {
    p_round: round.id,
    p_vote: vote,
    // So a late retry cannot count against a roll you have not seen.
    p_respins: round.respins_left,
  });
  return error ? FAILED : { ok: true, round: data as Round };
}

/** Clears the table for both cooks. */
export async function endRound(): Promise<RoundResponse> {
  const loaded = await loadRound();
  if (!loaded) return FAILED;
  const { supabase, round } = loaded;
  if (!round) return { ok: true, round: null };

  const { error } = await supabase.rpc("clear_table", { p_round: round.id });
  return error ? FAILED : { ok: true, round: null };
}
