"use client";

import { motion, useReducedMotion } from "motion/react";
import {
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { LockIcon } from "@/components/icons";
import { IngredientCard } from "@/components/ingredient-card";
import { IngredientIcon } from "@/components/ingredient-icon";
import {
  BUTTON_NAMES,
  REEL_LABELS,
  type ReelProps,
  type ReelResult,
  TEST_IDS,
} from "@/lib/spin/types";

/** One ingredient row in the scrolling strip. */
const ROW_PX = 160;
/** The column above the lock mark; rows either side of the middle one peek in. */
const WINDOW_PX = 280;
const CENTER_PX = (WINDOW_PX - ROW_PX) / 2;
/** How far the strip overshoots its resting place before settling back. */
const OVERSHOOT_PX = 14;
/** Reduced motion: short fade before the result is shown. */
const REDUCED_SETTLE_MS = 200;

/** Stable React key per result object, so a new result always remounts the strip. */
const resultKeys = new WeakMap<ReelResult, number>();
let lastResultKey = 0;
function keyFor(result: ReelResult): number {
  const known = resultKeys.get(result);
  if (known !== undefined) {
    return known;
  }
  lastResultKey += 1;
  resultKeys.set(result, lastResultKey);
  return lastResultKey;
}

export function Reel({
  reel,
  result,
  spinning,
  spinMs,
  locked,
  lockedBy,
  canLock,
  compact = false,
  onToggleLock,
  onLanded,
}: ReelProps) {
  const reduce = useReducedMotion() === true;
  const [settled, setSettled] = useState<ReelResult | null>(null);
  const settledRef = useRef<ReelResult | null>(null);
  const onLandedRef = useRef(onLanded);

  useEffect(() => {
    onLandedRef.current = onLanded;
  }, [onLanded]);

  // Fires onLanded once per result object, no matter how often the animation
  // callback or the effects run.
  const settle = useCallback(() => {
    if (result === null || settledRef.current === result) {
      return;
    }
    settledRef.current = result;
    setSettled(result);
    onLandedRef.current();
  }, [result]);

  // A spin is pending while this reel should scroll toward a result it has not
  // settled on yet. A re-spin keeps the old result on screen until the new one arrives.
  const pending = result !== null && spinning && settled !== result;
  const useStrip = pending && !locked && !reduce;

  useEffect(() => {
    if (!pending) {
      return;
    }
    if (locked) {
      // Defensive: a locked reel never scrolls, so settle it right away.
      settle();
      return;
    }
    if (!reduce) {
      return;
    }
    const timer = window.setTimeout(settle, REDUCED_SETTLE_MS);
    return () => window.clearTimeout(timer);
  }, [pending, locked, reduce, settle]);

  let body: ReactNode;
  if (result === null) {
    body = <Placeholder />;
  } else if (useStrip) {
    body = (
      <ScrollingStrip
        key={keyFor(result)}
        result={result}
        spinMs={spinMs}
        onSettled={settle}
      />
    );
  } else if (pending) {
    body = <Placeholder />;
  } else {
    body = (
      <motion.div
        key={keyFor(result)}
        className="h-full w-full"
        initial={{ opacity: 0, scale: reduce ? 1 : 0.85 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={
          reduce
            ? { duration: 0.2 }
            : { type: "spring", stiffness: 320, damping: 14 }
        }
      >
        <IngredientCard
          ingredient={result.ingredient}
          nameTestId={TEST_IDS.reelName(reel)}
        />
      </motion.div>
    );
  }

  const label = REEL_LABELS[reel];
  const lockName = locked ? BUTTON_NAMES.unlock(reel) : BUTTON_NAMES.lock(reel);

  // Your own locks (and solo ones) are butter; your partner's stay plain.
  const yours = locked && (!lockedBy || lockedBy === "you");

  return (
    <section
      data-testid={TEST_IDS.reel(reel)}
      aria-label={label}
      className={`relative flex min-w-0 flex-1 flex-col ${yours && !compact ? "bg-butter/30" : ""}`}
    >
      <div
        className="relative w-full overflow-hidden"
        style={{ height: compact ? 184 : WINDOW_PX }}
      >
        {body}
      </div>

      {compact ? null : (
        <div className="flex h-10 items-start justify-center px-1">
          {locked ? (
            <p
              className={`flex h-7 max-w-full items-center gap-1 rounded-full px-2 text-sm font-bold ${yours ? "bg-butter" : ""}`}
            >
              <LockIcon />
              <span className="sr-only">
                {lockedBy ? `Locked by ${lockedBy}` : "Locked"}
              </span>
              <span aria-hidden="true" className="truncate">
                {lockedBy === "you" ? "You" : (lockedBy ?? "Locked")}
              </span>
            </p>
          ) : canLock ? (
            <span className="text-slate">
              <LockIcon open />
            </span>
          ) : null}
        </div>
      )}

      {canLock ? (
        // The whole column is the control.
        <button
          type="button"
          aria-pressed={locked}
          aria-label={lockName}
          onClick={onToggleLock}
          className="absolute inset-0 -outline-offset-4"
        />
      ) : null}
    </section>
  );
}

function Placeholder() {
  return (
    <div className="flex h-full w-full items-center justify-center">
      <span
        aria-hidden="true"
        className="text-6xl font-bold leading-none text-cobalt/30"
      >
        ?
      </span>
    </div>
  );
}

/** Rows scroll up and settle on the landing ingredient. */
function ScrollingStrip({
  result,
  spinMs,
  onSettled,
}: {
  result: ReelResult;
  spinMs: number;
  onSettled: () => void;
}) {
  const filler = result.strip[0] ?? result.ingredient;
  // Two trailing fillers keep the overshoot from showing an empty window.
  // One filler above, so the row over the middle is never blank.
  const rows = [filler, ...result.strip, result.ingredient, filler, filler];
  const startY = CENTER_PX - ROW_PX;
  const restY = CENTER_PX - (result.strip.length + 1) * ROW_PX;
  const overshootY = restY - OVERSHOOT_PX;

  return (
    <motion.div
      data-testid="reel-strip"
      aria-hidden="true"
      className="absolute inset-x-0 top-0 w-full"
      initial={{ y: startY }}
      animate={{ y: [startY, overshootY, restY] }}
      transition={{
        duration: spinMs / 1000,
        times: [0, 0.8, 1],
        ease: ["easeOut", "easeInOut"],
      }}
      onAnimationComplete={() => onSettled()}
    >
      {rows.map((row, position) => (
        <div
          key={`${position}-${row.id}`}
          className="flex w-full flex-col items-center justify-center gap-3 px-1"
          style={{ height: ROW_PX }}
        >
          <IngredientIcon
            className={{
              emoji:
                "flex size-24 shrink-0 items-center justify-center text-7xl",
              sprite: "size-24",
            }}
            ingredient={row}
          />
          <span className="line-clamp-2 h-11 w-full break-words text-center text-base font-bold leading-[22px]">
            {row.name}
          </span>
        </div>
      ))}
    </motion.div>
  );
}
