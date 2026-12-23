"use client";

import { useEffect, useReducer, useRef, useState } from "react";
import { castVote, endRound, lockReel, spinRound } from "@/app/actions/round";
import { spin } from "@/app/actions/spin";
import { CookOff } from "@/components/cook-off";
import { CookTimer } from "@/components/cook-timer";
import { KitchenBar } from "@/components/kitchen-bar";
import { Reel } from "@/components/reel";
import { Results, resultsReady } from "@/components/results";
import { keptMessage, RoundVote } from "@/components/round-vote";
import { useDishes } from "@/components/use-dishes";
import { useSharedRound } from "@/components/use-shared-round";
import { createFeedback } from "@/lib/spin/feedback";
import { gameReducer, initialGameState, lockedIds } from "@/lib/spin/game";
import { canToggleLock, isVoting, type Vote } from "@/lib/spin/round";
import { clearRound, loadRound, saveRound } from "@/lib/spin/round-storage";
import {
  BUTTON_NAMES,
  type Feedback,
  MAX_RESPINS,
  REEL_KEYS,
  type ReelResult,
  TEST_IDS,
} from "@/lib/spin/types";
import { BUTTER, TEXT_LINK } from "@/lib/ui";

/** How long each reel scrolls, left to right, so they stop one after another. */
const SPIN_MS = [3000, 4000, 5000] as const;

function cookWithText(reels: readonly (ReelResult | null)[]): string {
  const [produce, protein, wildcard] = reels;
  if (!produce || !protein || !wildcard) return "";
  return `Cook with: ${produce.ingredient.name}, ${protein.ingredient.name} and ${wildcard.ingredient.name}`;
}

export function SlotMachine() {
  const [state, dispatch] = useReducer(gameReducer, initialGameState);
  // Created once on the client; every method of the feedback object is a no-op where audio is unavailable.
  const [feedback] = useState<Feedback>(createFeedback);
  // Synchronous guard so a double click cannot start two spins before React re-renders.
  const inFlight = useRef(false);
  const previousPhase = useRef(state.phase);
  const { shared, kitchen, activity, lastRoundId, round, announce, move } =
    useSharedRound(dispatch, state.phase === "spinning");

  // Restored after mount, so the first client render matches the server's.
  useEffect(() => {
    const round = loadRound();
    if (round) dispatch({ type: "round_restored", round });
  }, []);

  // Saves as soon as a spin resolves, so a refresh mid-animation is not a free re-spin.
  // While a request is in flight the previous save stands. An empty table saves
  // nothing, so the first render cannot wipe a round before it is restored.
  useEffect(() => {
    // The database keeps a kitchen's round, so only solo rounds are saved here.
    if (shared) clearRound();
    else if (!state.awaiting) saveRound(state);
  }, [state, shared]);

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
  // Once cooking starts the trays make way for the plate.
  const plateUp =
    showVote &&
    cooking &&
    (!!round?.started_at ||
      cookOff.dishes.length > 0 ||
      round?.status === "judging");
  // Likewise for the last result, until the next pull.
  const showResults =
    shared && state.phase === "idle" && !!partner && resultsReady(last.dishes);
  const judging = plateUp && round?.status === "judging";
  const lockerName = (index: number) => {
    const by = round?.locked_by[index];
    if (!by) return null;
    return by === me ? "you" : (partner?.name ?? "your partner");
  };

  async function handleSpin() {
    if (inFlight.current || state.phase === "spinning") return;
    inFlight.current = true;
    const request = { locked: lockedIds(state), avoid: state.seen };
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
      clearRound();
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

  return (
    <div className="flex w-full max-w-md flex-1 flex-col items-center gap-3">
      <div className="flex min-h-11 w-full items-center justify-between gap-2">
        <p
          data-testid={TEST_IDS.respinsLeft}
          aria-live="polite"
          className={plateUp ? "sr-only" : "text-left text-xl font-bold"}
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
        {kitchen ? <KitchenBar kitchen={kitchen} /> : null}
      </div>

      {showResults && me && partner ? (
        <Results dishes={last.dishes} me={me} partnerName={partner.name} />
      ) : null}

      {plateUp && !judging && round?.started_at ? (
        <CookTimer startedAt={round.started_at} minutes={round.timer_minutes} />
      ) : null}

      <ul
        className={
          showResults || judging
            ? "hidden"
            : `on-enamel ${plateUp ? "" : "max-h-128 flex-1"} flex w-full divide-x divide-navy/15 overflow-hidden rounded-3xl bg-enamel text-navy`
        }
      >
        {REEL_KEYS.map((reel, index) => (
          <li key={reel} className="flex min-w-0 flex-1">
            <Reel
              reel={reel}
              result={state.reels[index]}
              waiting={state.awaiting && !state.locked[index]}
              spinning={
                state.spinningReels[index] &&
                !state.awaiting &&
                state.reels[index] !== null
              }
              spinMs={SPIN_MS[index]}
              locked={state.locked[index]}
              lockedBy={shared ? lockerName(index) : null}
              compact={plateUp}
              canLock={
                shared
                  ? landed && !!round && !!me && canToggleLock(round, me, index)
                  : canRespin
              }
              onToggleLock={() => toggleLock(index)}
              onLanded={() => handleLanded(index)}
            />
          </li>
        ))}
      </ul>

      <p data-testid={TEST_IDS.status} aria-live="polite" className="sr-only">
        {spinning ? "Spinning…" : landed ? cookWithText(state.reels) : ""}
      </p>

      {/* Actions sit at the bottom of the screen, under your thumb. */}
      <div className="mt-auto flex w-full flex-col items-center gap-1">
        {showVote ? null : (
          <>
            <button
              type="button"
              onClick={primaryAction}
              disabled={primaryDisabled}
              className={`${BUTTER} w-full`}
            >
              {primaryLabel}
            </button>

            {shared ? null : (
              // Always takes its space, so nothing jumps when it appears.
              <button
                type="button"
                onClick={newRound}
                className={`${TEXT_LINK} ${canRespin ? "" : "invisible"}`}
              >
                {BUTTON_NAMES.newRound}
              </button>
            )}
          </>
        )}

        {state.error ? (
          <p
            role="alert"
            data-testid={TEST_IDS.error}
            className="rounded-xl bg-enamel px-3 py-1 text-sm font-semibold text-[#a11d1d]"
          >
            {state.error}
          </p>
        ) : null}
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
