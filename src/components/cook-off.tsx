"use client";

import { useEffect, useRef, useState } from "react";
import { DishPhoto } from "@/components/dish-photo";
import { CameraIcon } from "@/components/icons";
import type { useDishes } from "@/components/use-dishes";
import { CRITERIA, type Scores, TIMER_CHOICES } from "@/lib/kitchen/cookoff";
import type { Round } from "@/lib/spin/round";
import { BUTTER, ENAMEL, TEXT_LINK } from "@/lib/ui";

/** From a kept spin to the scores: timer, a photo each, then rate each other. */
export function CookOff({
  round,
  me,
  partner,
  cookOff,
  summary,
  onNewRound,
  className,
}: {
  round: Round;
  me: string;
  partner: { id: string; name: string };
  cookOff: ReturnType<typeof useDishes>;
  /** How the spin was settled, shown before cooking starts. */
  summary: string;
  onNewRound: () => void;
  /** Width before cooking starts, while the lever is still beside the machine. */
  className: string;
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
        <div
          className={`sticky bottom-0 z-10 flex flex-col items-center gap-2 bg-cobalt pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] ${className}`}
        >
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
              Waiting for {partner.name}'s score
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
            <div className="w-28">
              <DishPhoto dish={mine} name="you" />
            </div>
          ) : null}
          {mine || theirs ? (
            <p className="text-center text-base">
              {mine
                ? `Waiting for ${partner.name}`
                : `${partner.name}'s photo is in`}
            </p>
          ) : null}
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
