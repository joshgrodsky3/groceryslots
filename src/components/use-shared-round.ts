"use client";

import { type Dispatch, useCallback, useEffect, useRef, useState } from "react";
import type { KitchenView } from "@/components/kitchen-bar";
import { describeMove, type Move, parseMove } from "@/lib/kitchen/activity";
import { parseAvatar } from "@/lib/kitchen/avatar";
import type { GameAction } from "@/lib/spin/game";
import { pickReels } from "@/lib/spin/pick";
import {
  activeRound,
  ROUND_COLUMNS,
  type Round,
  type RoundResponse,
  spinKey,
  wasKept,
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
  /** False while this cook plays solo: the kitchen is left alone. */
  enabled: boolean,
) {
  const [kitchen, setKitchen] = useState<Omit<
    KitchenView,
    "partnerHere"
  > | null>(null);
  const [here, setHere] = useState<string[]>([]);
  const [activity, setActivity] = useState("");
  /** The round on screen, for locks and votes. */
  const [round, setRound] = useState<Round | null>(null);
  const partnerName = useRef("Your partner");
  const send = useRef<(move: Move) => void>(() => {});
  const pool = useRef<Ingredient[] | null>(null);
  const [lastRoundId, setLastRoundId] = useState<string | null>(null);
  const shown = useRef<Round | null>(null);
  /** Set after the first look, so opening the page doesn't replay a spin. */
  const seen = useRef(false);
  const busyRef = useRef(busy);
  const enabledRef = useRef(enabled);
  /** Bumped by every local move, so an older poll result is thrown away. */
  const version = useRef(0);
  const moving = useRef(false);

  useEffect(() => {
    busyRef.current = busy;
  }, [busy]);
  useEffect(() => {
    enabledRef.current = enabled;
  }, [enabled]);

  const show = useCallback(
    /** `force` settles our own move even if the round looks unchanged. */
    (round: Round | null, force = false) => {
      // A move that was still on its way when this cook went solo.
      if (!enabledRef.current) return;
      const before = shown.current;
      const first = !seen.current && !force;
      seen.current = true;
      if (!round) {
        shown.current = null;
        setRound(null);
        if (before || force) dispatch({ type: "new_round" });
        return;
      }
      if (!pool.current) return;
      // Same object when nothing changed, so polling doesn't re-render.
      setRound((old) =>
        JSON.stringify(old) === JSON.stringify(round) ? old : round,
      );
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
      const spins = (i: number) => !first && spun && !(before && locked[i]);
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
    if (!enabled || !process.env.NEXT_PUBLIC_SUPABASE_URL) return;
    const supabase = createClient();
    let stopped = false;
    let timer = 0;
    let joined: { id: string; leave: () => void } | null = null;

    /** Takes the last kitchen's round off the machine. */
    function clear() {
      joined?.leave();
      joined = null;
      shown.current = null;
      seen.current = false;
      setRound(null);
      setLastRoundId(null);
      dispatch({ type: "new_round" });
      setActivity("");
      setHere([]);
    }

    /** Live presence and "who did what". The round itself comes from polling. */
    function listen(kitchenId: string, userId: string) {
      if (joined?.id === kitchenId) return;
      clear();
      const channel = supabase.channel(`kitchen:${kitchenId}`, {
        config: { presence: { key: userId } },
      });
      channel
        .on("presence", { event: "sync" }, () =>
          setHere(Object.keys(channel.presenceState())),
        )
        .on("broadcast", { event: "move" }, ({ payload }) => {
          const move = parseMove(payload);
          if (!move) return;
          setActivity(describeMove(partnerName.current, move));
          // Look right away rather than at the next tick.
          window.clearTimeout(timer);
          loop();
        })
        .subscribe((status) => {
          if (status === "SUBSCRIBED") void channel.track({});
        });
      send.current = (move) => {
        void channel.send({ type: "broadcast", event: "move", payload: move });
      };
      joined = {
        id: kitchenId,
        leave: () => void supabase.removeChannel(channel),
      };
    }

    async function check() {
      const started = version.current;
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) return;
      const userId = session.user.id;

      const { data: membership, error: lost } = await supabase
        .from("kitchen_members")
        .select("kitchen_id, kitchens(name)")
        .eq("user_id", userId)
        .order("joined_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (stopped || lost) return;
      if (!membership) {
        // Left the kitchen, here or on another device.
        if (joined) {
          clear();
          setKitchen(null);
        }
        return;
      }
      const kitchenId = membership.kitchen_id as string;

      const { data: rows } = await supabase
        .from("kitchen_members")
        .select("user_id, profiles(display_name, avatar_url)")
        .eq("kitchen_id", kitchenId);
      if (!rows || stopped) return;
      const cooks = (
        rows as unknown as {
          user_id: string;
          profiles: {
            display_name: string | null;
            avatar_url: string | null;
          } | null;
        }[]
      ).map((row) => ({
        id: row.user_id,
        name: row.profiles?.display_name ?? "Cook",
        avatar: parseAvatar(row.profiles?.avatar_url),
      }));
      const you = cooks.find((cook) => cook.id === userId);
      if (!you) return;
      const partner = cooks.find((cook) => cook.id !== userId) ?? null;
      partnerName.current = partner?.name ?? "Your partner";
      listen(kitchenId, userId);
      setKitchen({
        name:
          (membership.kitchens as unknown as { name: string } | null)?.name ??
          "",
        you,
        partner,
      });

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
        .eq("kitchen_id", kitchenId)
        .order("created_at", { ascending: false })
        .limit(5);
      if (error || stopped) return;
      const stale = started !== version.current || moving.current;
      if (stale || busyRef.current) return;
      const recent = (data ?? []) as Round[];
      const kept = recent.find((r) => wasKept(r, cooks.length));
      setLastRoundId(kept?.id ?? null);
      show(activeRound(recent[0] ?? null));
    }

    let running = false;
    async function loop() {
      if (running) return;
      running = true;
      if (document.visibilityState === "visible") {
        await check().catch(() => {});
      }
      running = false;
      window.clearTimeout(timer);
      if (!stopped) timer = window.setTimeout(loop, POLL_MS);
    }
    loop();
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      // Going solo: hand back an empty machine.
      if (joined) clear();
      setKitchen(null);
    };
  }, [show, dispatch, enabled]);

  /** Records your own move and tells the partner. */
  const announce = useCallback((move: Move) => {
    setActivity(describeMove("You", move));
    send.current(move);
  }, []);

  /** Runs a change on the server and shows the result. */
  const move = useCallback(
    async (change: () => Promise<RoundResponse>): Promise<RoundResponse> => {
      moving.current = true;
      version.current += 1;
      try {
        const response = await change();
        if (response.ok) show(response.round, true);
        return response;
      } catch {
        return { ok: false, error: "Something went wrong. Try again." };
      } finally {
        moving.current = false;
        version.current += 1;
      }
    },
    [show],
  );

  return {
    shared: kitchen !== null,
    kitchen: kitchen && {
      ...kitchen,
      partnerHere: !!kitchen.partner && here.includes(kitchen.partner.id),
    },
    activity,
    lastRoundId,
    round,
    announce,
    move,
  };
}
