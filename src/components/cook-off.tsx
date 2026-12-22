"use client";

import { useEffect, useRef, useState } from "react";
import { DishPhoto } from "@/components/dish-photo";
import { CameraIcon } from "@/components/icons";
import { IngredientIcon } from "@/components/ingredient-icon";
import type { useDishes } from "@/components/use-dishes";
import {
  CRITERIA,
  type Scores,
  TIMER_CHOICES,
  timeLeft,
} from "@/lib/kitchen/cookoff";
import type { Round } from "@/lib/spin/round";
import type { Ingredient } from "@/lib/spin/types";
import { BUTTER, ENAMEL, TEXT_LINK } from "@/lib/ui";

/** From a kept spin to the scores: timer, a photo each, then rate each other. */
export function CookOff({
  round,
  me,
  partner,
  cookOff,
  summary,
  onNewRound,
  ingredients,
}: {
  round: Round;
  me: string;
  partner: { id: string; name: string };
  cookOff: ReturnType<typeof useDishes>;
  /** How the spin was settled, shown before cooking starts. */
  summary: string;
  onNewRound: () => void;
  ingredients: Ingredient[];
}) {
  const { dishes, scored, addPhoto, score, startTimer } = cookOff;
  const [minutes, setMinutes] = useState<number>(60);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState("");
  const [scores, setScores] = useState<Scores>({
    taste: 5,
    creativity: 5,
    ingredient_use: 5,
  });
  const [rated, setRated] = useState<ReadonlySet<string>>(new Set());
  const rate = (key: keyof Scores, value: number) => {
    setScores((old) => ({ ...old, [key]: value }));
    setRated((old) => new Set(old).add(key));
  };
  const [armed, setArmed] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    if (!armed) return;
    const timer = window.setTimeout(() => setArmed(false), 4000);
    return () => window.clearTimeout(timer);
  }, [armed]);

  const mine = dishes.find((d) => d.cookId === me);
  const theirs = dishes.find((d) => d.cookId === partner.id);
  const judging = round.status === "judging";
  const started = !!round.started_at || dishes.length > 0 || judging;
  // The reels fill a phone screen, so bring each new step into view.
  const panel = useRef<HTMLDivElement>(null);
  const step = judging ? "judging" : started ? "cooking" : "";
  useEffect(() => {
    if (step) panel.current?.scrollIntoView({ block: "nearest" });
  }, [step]);
  const cookWith = ingredients.map((i) => i.name);

  async function run(action: () => Promise<boolean>, message: string) {
    setBusy(true);
    setFailed("");
    const ok = await action().catch(() => false);
    if (!ok) setFailed(message);
    setBusy(false);
  }

  const left = round.started_at
    ? timeLeft(round.started_at, round.timer_minutes, now)
    : null;

  const skip = (
    <button
      type="button"
      onClick={() => (armed ? onNewRound() : setArmed(true))}
      className={TEXT_LINK}
    >
      {armed ? "Tap again to clear it for both" : "New round"}
    </button>
  );
  const error = failed ? (
    <p
      role="alert"
      className="rounded-xl bg-enamel px-3 py-1 text-sm font-semibold text-[#a11d1d]"
    >
      {failed}
    </p>
  ) : null;

  if (!started) {
    return (
      <>
        {/* Pinned like the vote buttons, so starting never needs a scroll. */}
        <div className="sticky bottom-0 z-10 flex w-full max-w-md flex-col items-center gap-2 bg-cobalt px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
          <p className="text-center text-sm">{summary}</p>
          <fieldset className="flex w-full gap-2">
            <legend className="sr-only">Cooking time</legend>
            {TIMER_CHOICES.map((choice) => (
              <button
                key={choice}
                type="button"
                aria-pressed={minutes === choice}
                onClick={() => setMinutes(choice)}
                className={`min-h-11 flex-1 rounded-xl border-2 text-base font-semibold ${
                  minutes === choice
                    ? "border-enamel bg-enamel text-navy"
                    : "border-mist/60"
                }`}
              >
                {choice} min
              </button>
            ))}
          </fieldset>
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              run(
                () => startTimer(minutes),
                "The timer didn't start. Try again.",
              )
            }
            className={`${BUTTER} w-full`}
          >
            Start cooking
          </button>
          {error}
        </div>
        {skip}
      </>
    );
  }

  return (
    <div
      ref={panel}
      className="flex w-full max-w-md flex-col items-center gap-4"
    >
      {judging ? (
        <h2 className="text-4xl font-bold text-butter">Time to judge</h2>
      ) : round.started_at ? (
        <p className="text-8xl font-bold text-butter" role="timer">
          {left ?? <span className="text-5xl">Time's up!</span>}
        </p>
      ) : null}

      {judging ? (
        <>
          {theirs ? (
            <div className="w-48">
              <DishPhoto dish={theirs} name={partner.name} />
            </div>
          ) : null}
          {scored ? (
            <p className="text-center text-base">
              Score sent. Waiting for {partner.name} to score yours.
            </p>
          ) : theirs ? (
            <div className="on-enamel flex w-full flex-col gap-2 rounded-3xl bg-enamel p-4 text-navy">
              <p className="text-lg font-bold">Rate {partner.name}'s dish</p>
              {CRITERIA.map((c) => (
                <label key={c.key} className="flex w-full flex-col text-base">
                  <span className="flex justify-between">
                    {c.label}
                    <span className="text-xl font-bold">
                      {rated.has(c.key) ? scores[c.key] : "?"}
                    </span>
                  </span>
                  <input
                    type="range"
                    min={1}
                    max={10}
                    value={scores[c.key]}
                    onChange={(e) => rate(c.key, Number(e.target.value))}
                    // A tap that leaves the thumb at 5 is still a choice.
                    onPointerUp={(e) =>
                      rate(c.key, Number(e.currentTarget.value))
                    }
                    className="h-11 w-full accent-cobalt"
                  />
                </label>
              ))}
              {rated.size < CRITERIA.length ? (
                <p className="text-center text-sm text-slate">
                  Set all three to send your score.
                </p>
              ) : null}
              <button
                type="button"
                disabled={busy || rated.size < CRITERIA.length}
                onClick={() =>
                  run(
                    () => score(theirs.id, scores),
                    "Your score didn't send. Try again.",
                  )
                }
                className={BUTTER}
              >
                Send score
              </button>
            </div>
          ) : null}
        </>
      ) : (
        <>
          {mine ? (
            <div className="w-64">
              <DishPhoto dish={mine} name="you" />
            </div>
          ) : (
            // The plate waiting to be filled.
            <ul
              aria-hidden="true"
              className="flex size-64 flex-wrap content-center items-center justify-center gap-2 rounded-full border-8 border-navy bg-enamel p-6"
            >
              {ingredients.map((ingredient) => (
                <li key={ingredient.id}>
                  <IngredientIcon
                    className={{ emoji: "text-6xl", sprite: "size-20" }}
                    ingredient={ingredient}
                  />
                </li>
              ))}
            </ul>
          )}
          <p className="text-center text-lg font-bold">
            Cook with: {cookWith.slice(0, -1).join(", ")} and {cookWith.at(-1)}
          </p>
          <p className="text-center text-sm text-mist">
            {mine
              ? `Your photo is in. Waiting for ${partner.name}.`
              : theirs
                ? `${partner.name}'s photo is in. Add yours when you're plated.`
                : "Add a photo of your dish when you're plated."}
          </p>
          <label
            className={`${mine ? ENAMEL : BUTTER} w-full cursor-pointer gap-2 focus-within:outline-3`}
          >
            <CameraIcon />
            {busy ? "Uploading…" : mine ? "Retake photo" : "Add dish photo"}
            <input
              type="file"
              accept="image/*"
              disabled={busy}
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) {
                  run(
                    () => addPhoto(file, 2),
                    "That photo didn't upload. Try again.",
                  );
                }
              }}
            />
          </label>
        </>
      )}
      {error}
      {skip}
    </div>
  );
}
