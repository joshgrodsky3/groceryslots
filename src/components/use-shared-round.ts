"use client";

import { type Dispatch, useCallback, useEffect, useRef, useState } from "react";
import type { GameAction } from "@/lib/spin/game";
import { pickReels } from "@/lib/spin/pick";
import {
  activeRound,
  ROUND_COLUMNS,
  type Round,
  type RoundResponse,
  spinKey,
} from "@/lib/spin/round";
import type { Ingredient } from "@/lib/spin/types";
import { createClient } from "@/lib/supabase/client";

/** How often to look for the other cook's moves. */
const POLL_MS = 1500;

/**
 * Keeps the slot machine in step with the kitchen's round. Cooks without a
 * kitchen get `shared: false` and play solo, as before.
 */
export function useSharedRound(
  dispatch: Dispatch<GameAction>,
  /** True while reels are scrolling; updates wait until they stop. */
  busy: boolean,
) {
  const [shared, setShared] = useState(false);
  const pool = useRef<Ingredient[] | null>(null);
  const shown = useRef<Round | null>(null);
  const busyRef = useRef(busy);
  /** Bumped by every local move, so an older poll result is thrown away. */
  const version = useRef(0);
  const moving = useRef(false);

  useEffect(() => {
    busyRef.current = busy;
  }, [busy]);

  const show = useCallback(
    /** `force` settles our own move even if the round looks unchanged. */
    (round: Round | null, force = false) => {
      const before = shown.current;
      if (!round) {
        shown.current = null;
        if (before || force) dispatch({ type: "new_round" });
        return;
      }
      if (!pool.current) return;
      const spun = !before || spinKey(before) !== spinKey(round);
      if (
        !force &&
        !spun &&
        String(before.locked_reels) === String(round.locked_reels)
      ) {
        return;
      }
      shown.current = round;
      const locked = round.locked_reels;
      const spins = (i: number) => spun && !(before && locked[i]);
      dispatch({
        type: "sync",
        reels: pickReels(pool.current, round.ingredient_ids),
        locked,
        respinsLeft: round.respins_left,
        spinning: [spins(0), spins(1), spins(2)],
      });
    },
    [dispatch],
  );

  useEffect(() => {
    // No database configured (e2e runs on the spin fixture).
    if (!process.env.NEXT_PUBLIC_SUPABASE_URL) return;
    const supabase = createClient();
    let stopped = false;
    let timer = 0;

    async function check() {
      const started = version.current;
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) return;

      const { data: membership } = await supabase
        .from("kitchen_members")
        .select("kitchen_id")
        .eq("user_id", session.user.id)
        .order("joined_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (!membership) return;

      if (!pool.current) {
        const { data } = await supabase
          .from("ingredients")
          .select("id, name, category, aisle, difficulty, emoji, price_band");
        if (!data?.length) return;
        pool.current = data as Ingredient[];
      }

      const { data, error } = await supabase
        .from("rounds")
        .select(ROUND_COLUMNS)
        .eq("kitchen_id", membership.kitchen_id)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error || stopped) return;
      setShared(true);
      const stale = started !== version.current || moving.current;
      if (!stale && !busyRef.current) show(activeRound(data as Round | null));
    }

    async function loop() {
      if (document.visibilityState === "visible") {
        await check().catch(() => {});
      }
      if (!stopped) timer = window.setTimeout(loop, POLL_MS);
    }
    loop();
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  }, [show]);

  /** Runs a change on the server and shows the result. Returns an error message. */
  const move = useCallback(
    async (change: () => Promise<RoundResponse>): Promise<string | null> => {
      moving.current = true;
      version.current += 1;
      try {
        const response = await change();
        if (!response.ok) return response.error;
        show(response.round, true);
        return null;
      } catch {
        return "Something went wrong. Try again.";
      } finally {
        moving.current = false;
        version.current += 1;
      }
    },
    [show],
  );

  return { shared, move };
}
