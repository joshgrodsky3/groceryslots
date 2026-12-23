"use client";

import { useReducedMotion } from "motion/react";
import { useEffect, useReducer, useRef, useState } from "react";
import { castVote, endRound, lockReel, spinRound } from "@/app/actions/round";
import { spin } from "@/app/actions/spin";
import { CookOff } from "@/components/cook-off";
import { CookTimer } from "@/components/cook-timer";
import { KitchenBar } from "@/components/kitchen-bar";
import { LEVER_WIDTH, Lever } from "@/components/lever";
import { Reel } from "@/components/reel";
import { Results, resultsReady } from "@/components/results";
import { keptMessage, RoundVote } from "@/components/round-vote";
import { useDishes } from "@/components/use-dishes";
import { useSharedRound } from "@/components/use-shared-round";
import { setSolo, useSolo } from "@/lib/kitchen/solo";
import { createFeedback } from "@/lib/spin/feedback";
import { gameReducer, initialGameState, lockedIds } from "@/lib/spin/game";
import { PALETTE_VARS } from "@/lib/spin/palette";
import { landingTicks, waitingTicks } from "@/lib/spin/roll";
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

/** A little wider than the column, leaving room for the lever on the right. */
const LEVER_ROW = "w-[calc(100%+1.5rem)] sm:w-[calc(100%+8rem)]";
// Padded by a lever width each side, so things line up with the cabinet. The
// narrowest phones have no left gutter: there the cabinet shifts over instead.
const BESIDE_LEVER = `${LEVER_ROW} pr-11 min-[360px]:px-12 sm:px-16`;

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
  const reduce = useReducedMotion() === true;
  const previousPhase = useRef(state.phase);
  const solo = useSolo();
  // Clearing a solo round takes two taps, as in a kitchen.
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const timer = window.setTimeout(() => setArmed(false), 4000);
    return () => window.clearTimeout(timer);
  }, [armed]);
  const { shared, kitchen, activity, lastRoundId, round, announce, move } =
    useSharedRound(dispatch, state.phase === "spinning", !solo);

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

  // Reels that waited for the server are already at speed when they start to land.
  const waited = useRef(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: a reel landing must not restart the ticking
  useEffect(() => {
    if (state.phase !== "spinning" || reduce) {
      waited.current = false;
      return;
    }
    const turning = [0, 1, 2].filter((i) => state.spinningReels[i]);
    feedback.roll(
      state.awaiting
        ? waitingTicks(turning, SPIN_MS)
        : landingTicks(turning, SPIN_MS, waited.current),
    );
    waited.current = state.awaiting;
    return feedback.stopRoll;
  }, [state.phase, state.awaiting, reduce, feedback]);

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
  // Once the plate is up or the scores are out, the machine takes the full width.
  const hasLever = !plateUp && !showResults;
  const beside = hasLever ? BESIDE_LEVER : "w-full";
  const lockerName = (index: number) => {
    const by = round?.locked_by[index];
    if (!by) return null;
    return by === me ? "you" : (partner?.name ?? "your partner");
  };

  async function handleSpin() {
    if (inFlight.current || state.phase === "spinning") return;
    inFlight.current = true;
    setArmed(false);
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

  /** The solo buttons: the first tap only arms. */
  function askNewRound() {
    if (!shared && !armed) {
      setArmed(true);
      return;
    }
    setArmed(false);
    newRound();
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
  const newRoundLabel =
    armed && !shared ? "Tap again to clear" : BUTTON_NAMES.newRound;
  const primaryLabel = !landed
    ? rerolling
      ? "Re-rolling…"
      : BUTTON_NAMES.pull
    : canRespin
      ? BUTTON_NAMES.respin
      : newRoundLabel;
  const primaryAction = !landed || canRespin ? handleSpin : askNewRound;
  const primaryDisabled = spinning || (canRespin && allLocked);
  // The lever only ever spins: never "New round", and never over a vote.
  const leverDisabled = shared ? landed : landed && (!canRespin || allLocked);

  return (
    <div
      className="flex w-full max-w-md flex-1 flex-col items-center gap-3"
      style={PALETTE_VARS}
    >
      <div className={`flex min-h-11 items-center gap-2 ${beside}`}>
        <p
          data-testid={TEST_IDS.respinsLeft}
          aria-live="polite"
          className={
            plateUp
              ? "sr-only"
              : `text-xl font-bold ${
                  shared
                    ? // A long kitchen name shortens before the roll count wraps.
                      `text-left ${landed ? "shrink-0" : ""}`
                    : "w-full text-center"
                }`
          }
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

      <div
        data-with-lever={hasLever || undefined}
        className={
          showResults || judging
            ? "hidden"
            : `flex ${hasLever ? LEVER_ROW : "w-full"} ${plateUp ? "" : "max-h-128 flex-1"}`
        }
      >
        {/* As wide as the lever, so the cabinet itself is centred under the title. */}
        {hasLever ? (
          <div
            aria-hidden="true"
            className={`${LEVER_WIDTH} hidden shrink-0 min-[360px]:block`}
          />
        ) : null}
        <ul className="cabinet flex min-w-0 flex-1 p-[5px] sm:p-2.5">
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
        {hasLever ? (
          // The lever's left edge is its mount, so it sits flush against the cabinet.
          <div className="flex items-center">
            <Lever
              onPull={handleSpin}
              onNotch={feedback.notch}
              disabled={leverDisabled}
              engaged={spinning}
            />
          </div>
        ) : null}
      </div>

      <p data-testid={TEST_IDS.status} aria-live="polite" className="sr-only">
        {spinning ? "Spinning…" : landed ? cookWithText(state.reels) : ""}
      </p>

      {/* Actions sit at the bottom of the screen, under your thumb. */}
      <div className={`mt-auto flex flex-col items-center gap-1 ${beside}`}>
        {showVote ? null : (
          <>
            <button
              type="button"
              // aria-disabled, not disabled, so keyboard focus survives a spin.
              onClick={() => {
                if (!primaryDisabled) primaryAction();
              }}
              aria-disabled={primaryDisabled}
              className={`${BUTTER} w-full`}
            >
              {primaryLabel}
            </button>

            {shared ? null : (
              // Always takes its space, so nothing jumps when it appears.
              <button
                type="button"
                onClick={askNewRound}
                className={`${TEXT_LINK} ${canRespin ? "" : "invisible"}`}
              >
                {newRoundLabel}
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
          className={beside}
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
          className={beside}
          me={me}
          onNewRound={newRound}
          onSolo={() => setSolo(true)}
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
