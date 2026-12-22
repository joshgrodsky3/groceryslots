"use client";

import { useEffect, useReducer, useRef, useState } from "react";
import { castVote, endRound, lockReel, spinRound } from "@/app/actions/round";
import { spin } from "@/app/actions/spin";
import { CookOff } from "@/components/cook-off";
import { KitchenBar } from "@/components/kitchen-bar";
import { Reel } from "@/components/reel";
import { Results } from "@/components/results";
import { keptMessage, RoundVote } from "@/components/round-vote";
import { useDishes } from "@/components/use-dishes";
import { useSharedRound } from "@/components/use-shared-round";
import { createFeedback } from "@/lib/spin/feedback";
import { gameReducer, initialGameState, lockedIds } from "@/lib/spin/game";
import { canToggleLock, isVoting, type Vote } from "@/lib/spin/round";
import {
  BUTTON_NAMES,
  type Feedback,
  MAX_RESPINS,
  REEL_KEYS,
  type ReelResult,
  TEST_IDS,
} from "@/lib/spin/types";

/** How long each reel scrolls, left to right, so they stop one after another. */
const SPIN_MS = [3000, 4000, 5000] as const;

const PRIMARY_BUTTON =
  "inline-flex h-12 w-full max-w-xs items-center justify-center rounded-full bg-zinc-950 px-8 text-base font-semibold text-white transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-zinc-50 dark:text-zinc-950";

const SECONDARY_BUTTON =
  "inline-flex h-12 w-full max-w-xs items-center justify-center rounded-full border border-zinc-300 bg-white px-6 text-base font-medium text-zinc-900 transition-colors hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-50 dark:hover:bg-zinc-900";

function cookWithText(reels: readonly (ReelResult | null)[]): string {
  const [produce, protein, wildcard] = reels;
  if (!produce || !protein || !wildcard) return "";
  return `Cook with: ${produce.ingredient.name}, ${protein.ingredient.name} and ${wildcard.ingredient.name}`;
}

export function SlotMachine() {
  const [state, dispatch] = useReducer(gameReducer, initialGameState);
  // Created once on the client; every method of the feedback object is a no-op where audio is unavailable.
  const [feedback] = useState<Feedback>(createFeedback);
  const [muted, setMuted] = useState(false);
  // Synchronous guard so a double click cannot start two spins before React re-renders.
  const inFlight = useRef(false);
  const previousPhase = useRef(state.phase);
  const {
    shared,
    kitchen,
    activity,
    lastMeal,
    lastRoundId,
    round,
    announce,
    move,
  } = useSharedRound(dispatch, state.phase === "spinning");

  useEffect(() => {
    setMuted(feedback.isMuted());
  }, [feedback]);

  useEffect(() => {
    // A failed re-spin also ends in "landed" (with the old results); only a completed spin plays the chime.
    if (
      previousPhase.current === "spinning" &&
      state.phase === "landed" &&
      state.error === null
    ) {
      feedback.done();
    }
    previousPhase.current = state.phase;
  }, [state.phase, state.error, feedback]);

  const landed = state.phase === "landed";
  const spinning = state.phase === "spinning";
  const canRespin = landed && state.respinsLeft > 0;
  const allLocked = state.locked.every(Boolean);
  const me = kitchen?.you.id;
  const partner = kitchen?.partner ?? null;
  const voting = !!round && isVoting(round);
  const showVote = shared && landed && !!round && !!me;
  // A kept spin with two cooks goes on to the cook-off.
  const cooking = !!round && !!partner && !voting;
  const cookOff = useDishes(
    showVote && cooking ? (round?.id ?? null) : null,
    me ?? null,
    true,
  );
  const last = useDishes(
    shared && state.phase === "idle" ? lastRoundId : null,
    me ?? null,
    false,
  );
  const lockerName = (index: number) => {
    const by = round?.locked_by[index];
    if (!by) return null;
    return by === me ? "you" : (partner?.name ?? "your partner");
  };

  async function handleSpin() {
    if (inFlight.current || state.phase === "spinning") return;
    inFlight.current = true;
    const request = { locked: lockedIds(state) };
    feedback.pull();
    dispatch({ type: "spin_started" });
    try {
      if (shared) {
        const response = await move(spinRound);
        if (!response.ok) {
          dispatch({ type: "spin_failed", error: response.error });
        } else announce({ type: "pull" });
        return;
      }
      const response = await spin(request);
      if (response.ok) {
        dispatch({ type: "spin_resolved", reels: response.reels });
      } else {
        dispatch({ type: "spin_failed", error: response.error });
      }
    } catch {
      dispatch({
        type: "spin_failed",
        error: "Something went wrong. Try again.",
      });
    } finally {
      inFlight.current = false;
    }
  }

  function handleLanded(index: number) {
    feedback.land(index);
    dispatch({ type: "reel_landed", index });
  }

  async function newRound() {
    if (!shared) {
      dispatch({ type: "new_round" });
      return;
    }
    const response = await move(endRound);
    if (!response.ok) {
      dispatch({ type: "spin_failed", error: response.error });
    } else announce({ type: "new_round" });
  }

  async function toggleLock(index: number) {
    if (!shared) {
      dispatch({ type: "toggle_lock", index });
      return;
    }
    // The database enforces one lock each, so wait for its answer.
    const locked = !round?.locked_by[index];
    const response = await move(() => lockReel(index, locked));
    if (response.ok && !!response.round?.locked_by[index] === locked) {
      announce({ type: "lock", index, locked });
    }
  }

  async function vote(choice: Vote) {
    if (inFlight.current) return;
    inFlight.current = true;
    if (choice === "reroll") feedback.pull();
    const before = round?.respins_left;
    const response = await move(() => castVote(choice));
    inFlight.current = false;
    if (!response.ok) {
      dispatch({ type: "spin_failed", error: response.error });
    } else if (response.round) {
      const { respins_left, status } = response.round;
      announce({
        type:
          respins_left !== before
            ? "respin"
            : status === "cooking"
              ? "keep"
              : "vote",
      });
    }
  }

  function toggleMute() {
    const next = !muted;
    feedback.setMuted(next);
    setMuted(next);
  }

  const muteLabel = muted ? BUTTON_NAMES.unmute : BUTTON_NAMES.mute;

  const rerolling = shared && spinning && state.respinsLeft < MAX_RESPINS;
  const primaryLabel = !landed
    ? rerolling
      ? "Re-rolling…"
      : BUTTON_NAMES.pull
    : canRespin
      ? BUTTON_NAMES.respin
      : BUTTON_NAMES.newRound;
  const primaryAction = !landed
    ? handleSpin
    : canRespin
      ? handleSpin
      : newRound;
  const primaryDisabled = spinning || (canRespin && allLocked);

  const muteButton = (
    <button
      type="button"
      onClick={toggleMute}
      aria-label={muteLabel}
      title={muteLabel}
      className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border border-zinc-300 bg-white px-3 text-lg text-zinc-700 transition-colors hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-900"
    >
      <span aria-hidden="true">{muted ? "🔇" : "🔊"}</span>
    </button>
  );

  return (
    <div
      className={`flex w-full max-w-3xl flex-col items-center ${shared ? "gap-3" : "gap-6"}`}
    >
      {kitchen ? <KitchenBar kitchen={kitchen} /> : null}

      {/* The last cook-off goes above the empty reels, so it is seen first. */}
      {shared && state.phase === "idle" && me && partner ? (
        <Results dishes={last.dishes} me={me} partnerName={partner.name} />
      ) : null}

      <div className="flex w-full flex-col gap-0">
        {shared ? null : (
          <div className="mb-2 flex w-full justify-end">{muteButton}</div>
        )}

        <ul className="grid w-full grid-cols-3 items-stretch gap-2 sm:gap-6">
          {REEL_KEYS.map((reel, index) => (
            <li key={reel} className="flex min-w-0">
              <Reel
                reel={reel}
                result={state.reels[index]}
                spinning={
                  state.spinningReels[index] &&
                  !state.awaiting &&
                  state.reels[index] !== null
                }
                spinMs={SPIN_MS[index]}
                locked={state.locked[index]}
                lockedBy={shared ? lockerName(index) : null}
                canLock={
                  shared
                    ? landed &&
                      !!round &&
                      !!me &&
                      canToggleLock(round, me, index)
                    : canRespin
                }
                onToggleLock={() => toggleLock(index)}
                onLanded={() => handleLanded(index)}
              />
            </li>
          ))}
        </ul>
        {shared ? (
          <div className="mt-2 flex items-center justify-between gap-2">
            <p className="text-left text-xs text-zinc-500 dark:text-zinc-400">
              You both cook these three. One lock each per round.
            </p>
            {muteButton}
          </div>
        ) : null}
      </div>

      {/* Fixed-height rows so the primary button stays put across idle, spinning and landed. */}
      <div className="flex w-full flex-col items-center gap-2">
        {shared && state.phase === "idle" && lastMeal.length === 3 ? (
          <p className="text-sm text-zinc-600 dark:text-zinc-300">
            Last meal: {lastMeal[0]}, {lastMeal[1]} and {lastMeal[2]}
          </p>
        ) : null}
        <p
          data-testid={TEST_IDS.status}
          aria-live="polite"
          // In a kitchen the reels already name all three; keep this for screen readers.
          className={
            shared && landed
              ? "sr-only"
              : "flex min-h-12 items-center justify-center text-center text-base font-medium text-zinc-800 dark:text-zinc-200"
          }
        >
          {spinning ? "Spinning…" : landed ? cookWithText(state.reels) : ""}
        </p>

        <p
          data-testid={TEST_IDS.respinsLeft}
          aria-live="polite"
          className="flex min-h-5 items-center text-sm text-zinc-500 dark:text-zinc-400"
        >
          {/* Until the reels land, this line says what your partner did. */}
          {shared && !landed && activity
            ? activity
            : landed || state.respinsLeft < MAX_RESPINS
              ? shared
                ? `Roll ${MAX_RESPINS + 1 - state.respinsLeft} of ${MAX_RESPINS + 1}`
                : `${state.respinsLeft} ${state.respinsLeft === 1 ? "re-spin" : "re-spins"} left`
              : ""}
        </p>

        {showVote ? null : (
          <>
            <button
              type="button"
              onClick={primaryAction}
              disabled={primaryDisabled}
              className={PRIMARY_BUTTON}
            >
              {primaryLabel}
            </button>

            {canRespin && !shared ? (
              <button
                type="button"
                onClick={newRound}
                className={SECONDARY_BUTTON}
              >
                {BUTTON_NAMES.newRound}
              </button>
            ) : shared ? null : (
              <div aria-hidden="true" className="h-12 w-full max-w-xs" />
            )}
          </>
        )}

        <div className="flex min-h-5 items-center justify-center">
          {state.error ? (
            <p
              role="alert"
              data-testid={TEST_IDS.error}
              className="text-sm text-red-600 dark:text-red-400"
            >
              {state.error}
            </p>
          ) : null}
        </div>
      </div>

      {showVote && round && me && partner && cooking ? (
        <CookOff
          key={round.id}
          cookOff={cookOff}
          me={me}
          onNewRound={newRound}
          partner={partner}
          round={round}
          summary={keptMessage(round, me, partner)}
        />
      ) : showVote && round && me ? (
        <RoundVote
          key={round.id}
          me={me}
          onNewRound={newRound}
          onVote={vote}
          partner={partner}
          partnerHere={!!kitchen?.partnerHere}
          round={round}
          voting={voting}
        />
      ) : null}
    </div>
  );
}
