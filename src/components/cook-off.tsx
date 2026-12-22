"use client";

import { useEffect, useRef, useState } from "react";
import { DishPhoto } from "@/components/dish-photo";
import type { useDishes } from "@/components/use-dishes";
import {
  CRITERIA,
  type Scores,
  TIMER_CHOICES,
  timeLeft,
} from "@/lib/kitchen/cookoff";
import type { Round } from "@/lib/spin/round";

const BUTTON =
  "inline-flex min-h-12 w-full items-center justify-center rounded-full border px-4 text-base font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500 disabled:cursor-not-allowed disabled:opacity-40";
const PRIMARY = `${BUTTON} border-amber-400 bg-amber-400 text-zinc-950`;
const QUIET = `${BUTTON} border-zinc-300 bg-white text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-50`;

/** From a kept spin to the scores: timer, a photo each, then rate each other. */
export function CookOff({
  round,
  me,
  partner,
  cookOff,
  summary,
  onNewRound,
}: {
  round: Round;
  me: string;
  partner: { id: string; name: string };
  cookOff: ReturnType<typeof useDishes>;
  /** How the spin was settled, shown before cooking starts. */
  summary: string;
  onNewRound: () => void;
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
      className="min-h-11 px-4 text-sm text-zinc-500 underline underline-offset-4 dark:text-zinc-400"
    >
      {armed ? "Tap again to clear it for both" : "New round"}
    </button>
  );
  const error = failed ? (
    <p role="alert" className="text-sm text-red-600 dark:text-red-400">
      {failed}
    </p>
  ) : null;

  if (!started) {
    return (
      // Pinned like the vote buttons, so starting never needs a scroll.
      <div className="sticky bottom-0 z-10 flex w-full max-w-md flex-col items-center gap-2 bg-zinc-50/95 px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur dark:bg-black/95">
        <p className="text-sm text-zinc-600 dark:text-zinc-300">{summary}</p>
        <fieldset className="flex w-full gap-2">
          <legend className="sr-only">Cooking time</legend>
          {TIMER_CHOICES.map((choice) => (
            <button
              key={choice}
              type="button"
              aria-pressed={minutes === choice}
              onClick={() => setMinutes(choice)}
              className={`min-h-11 flex-1 rounded-full border text-sm font-medium ${
                minutes === choice
                  ? "border-amber-400 text-amber-600 dark:text-amber-400"
                  : "border-zinc-300 dark:border-zinc-700"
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
            run(() => startTimer(minutes), "The timer didn't start. Try again.")
          }
          className={PRIMARY}
        >
          Start cooking
        </button>
        {error}
        {skip}
      </div>
    );
  }

  return (
    <div
      ref={panel}
      className="flex w-full max-w-md flex-col items-center gap-3"
    >
      {judging ? (
        <h2 className="text-xl font-semibold">Time to judge</h2>
      ) : round.started_at ? (
        <p className="text-3xl font-semibold tabular-nums" role="timer">
          {left ?? "Time's up!"}
        </p>
      ) : null}

      {judging ? (
        <>
          {theirs ? (
            <div className="w-full max-w-xs">
              <DishPhoto dish={theirs} name={partner.name} />
            </div>
          ) : null}
          {scored ? (
            <p className="text-sm">
              Score sent. Waiting for {partner.name} to score yours.
            </p>
          ) : theirs ? (
            <>
              <p className="text-sm font-medium">Rate {partner.name}'s dish</p>
              {CRITERIA.map((c) => (
                <label key={c.key} className="flex w-full flex-col text-sm">
                  <span className="flex justify-between">
                    {c.label}
                    <span className="font-semibold">{scores[c.key]}</span>
                  </span>
                  <input
                    type="range"
                    min={1}
                    max={10}
                    value={scores[c.key]}
                    onChange={(e) =>
                      setScores({ ...scores, [c.key]: Number(e.target.value) })
                    }
                    className="h-11 w-full accent-amber-500"
                  />
                </label>
              ))}
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  run(
                    () => score(theirs.id, scores),
                    "Your score didn't send. Try again.",
                  )
                }
                className={PRIMARY}
              >
                Send score
              </button>
            </>
          ) : null}
        </>
      ) : (
        <>
          {mine ? (
            <div className="w-40">
              <DishPhoto dish={mine} name="you" />
            </div>
          ) : null}
          <p className="text-sm text-zinc-600 dark:text-zinc-300">
            {mine
              ? `Your photo is in. Waiting for ${partner.name}.`
              : theirs
                ? `${partner.name}'s photo is in. Add yours when you're plated.`
                : "Add a photo of your dish when you're plated."}
          </p>
          <label
            className={`${mine ? QUIET : PRIMARY} cursor-pointer focus-within:outline-2`}
          >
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
