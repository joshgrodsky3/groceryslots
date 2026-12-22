"use client";

import { useCallback, useEffect, useState } from "react";
import { type Scores, total } from "@/lib/kitchen/cookoff";
import { createClient } from "@/lib/supabase/client";

export type Dish = {
  id: string;
  cookId: string;
  photo: string | null;
  /** The score it got; hidden by the database until both have scored. */
  total: number | null;
  scores: Scores | null;
};

export type Dishes = {
  dishes: Dish[];
  /** You have rated your partner's dish. */
  scored: boolean;
};

const EMPTY: Dishes = { dishes: [], scored: false };
const BUCKET = "dishes";
const MAX_SIDE = 1200;

/** Phone photos are huge, so shrink before uploading. */
async function shrink(file: File): Promise<Blob> {
  const image = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  canvas.getContext("2d")?.drawImage(image, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("no image"))),
      "image/jpeg",
      0.85,
    ),
  );
}

/** The dishes of one round, kept current while `live`. */
export function useDishes(
  roundId: string | null,
  me: string | null,
  live: boolean,
) {
  const [state, setState] = useState<Dishes & { roundId: string | null }>({
    ...EMPTY,
    roundId: null,
  });

  const load = useCallback(async () => {
    if (!roundId || !me) return;
    const supabase = createClient();
    const [{ data: dishes }, { data: votes }] = await Promise.all([
      supabase
        .from("dishes")
        .select("id, cook_id, photo_path")
        .eq("round_id", roundId),
      supabase
        .from("votes")
        .select("dish_id, voter_id, taste, creativity, ingredient_use")
        .eq("round_id", roundId),
    ]);
    if (!dishes) return;
    const paths = dishes.flatMap((d) => (d.photo_path ? [d.photo_path] : []));
    const signed = paths.length
      ? (await supabase.storage.from(BUCKET).createSignedUrls(paths, 3600)).data
      : [];
    const next: Dishes = {
      scored: !!votes?.some((v) => v.voter_id === me),
      dishes: dishes.map((dish) => {
        const vote = votes?.find((v) => v.dish_id === dish.id);
        return {
          id: dish.id,
          cookId: dish.cook_id,
          photo:
            signed?.find((s) => s.path === dish.photo_path)?.signedUrl ?? null,
          total: vote ? total(vote) : null,
          scores: vote ?? null,
        };
      }),
    };
    setState((old) => {
      // A fresh signed URL each look would reload the picture, so keep the first.
      const before = old.roundId === roundId ? old.dishes : [];
      return {
        ...next,
        roundId,
        dishes: next.dishes.map((dish) => ({
          ...dish,
          photo: before.find((d) => d.id === dish.id)?.photo ?? dish.photo,
        })),
      };
    });
  }, [roundId, me]);

  useEffect(() => {
    load().catch(() => {});
    if (!live) return;
    const timer = window.setInterval(() => load().catch(() => {}), 2000);
    return () => window.clearInterval(timer);
  }, [load, live]);

  /** Uploads (or retakes) your photo. Once both are in, judging starts. */
  async function addPhoto(file: File, cooks: number): Promise<boolean> {
    if (!roundId || !me) return false;
    const supabase = createClient();
    const path = `${roundId}/${me}.jpg`;
    const upload = await supabase.storage
      .from(BUCKET)
      .upload(path, await shrink(file), {
        contentType: "image/jpeg",
        upsert: true,
      });
    if (upload.error) return false;
    const { error } = await supabase
      .from("dishes")
      .upsert(
        { round_id: roundId, cook_id: me, photo_path: path },
        { onConflict: "round_id,cook_id" },
      );
    if (error) return false;
    const { data } = await supabase
      .from("dishes")
      .select("id")
      .eq("round_id", roundId);
    if ((data?.length ?? 0) >= cooks) {
      await supabase
        .from("rounds")
        .update({ status: "judging" })
        .eq("id", roundId)
        .eq("status", "cooking");
    }
    // A retake has the same path, so drop the old address.
    setState({ ...EMPTY, roundId: null });
    await load();
    return true;
  }

  async function score(dishId: string, scores: Scores): Promise<boolean> {
    if (!roundId || !me) return false;
    const supabase = createClient();
    const { error } = await supabase
      .from("votes")
      .insert({ round_id: roundId, dish_id: dishId, voter_id: me, ...scores });
    // 23505: already scored, from another tab.
    if (error && error.code !== "23505") return false;
    const finished = await supabase.rpc("finish_judging", {
      p_round: roundId,
    });
    await load();
    return !finished.error;
  }

  async function startTimer(minutes: number): Promise<boolean> {
    if (!roundId) return false;
    const { error } = await createClient()
      .from("rounds")
      .update({
        status: "cooking",
        started_at: new Date().toISOString(),
        timer_minutes: minutes,
      })
      .eq("id", roundId)
      .is("started_at", null);
    return !error;
  }

  const current = state.roundId === roundId ? state : EMPTY;
  return {
    dishes: current.dishes,
    scored: current.scored,
    addPhoto,
    score,
    startTimer,
  };
}
