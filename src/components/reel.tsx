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

/** One ingredient row in the scrolling strip, and the height of the reel window. */
const ROW_PX = 92;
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

  // A locked tray turns butter, handles and rim.
  const handle = `absolute top-1/2 h-12 w-4 -translate-y-1/2 rounded-lg ${locked ? "bg-butter" : "bg-navy"}`;

  return (
    <section
      data-testid={TEST_IDS.reel(reel)}
      aria-label={label}
      className="on-enamel relative w-full min-w-0"
    >
      <span aria-hidden="true" className={`${handle} -left-2`} />
      <span aria-hidden="true" className={`${handle} -right-2`} />
      <div
        className={`relative flex items-center gap-2 rounded-3xl border-[7px] bg-enamel px-2 text-navy shadow-lg shadow-navy/30 ${
          locked ? "border-butter ring-2 ring-navy" : "border-navy"
        }`}
      >
        <div
          className="relative min-w-0 flex-1 overflow-hidden"
          style={{ height: ROW_PX }}
        >
          {body}
        </div>

        <div className="flex w-22 shrink-0 flex-col items-center">
          <span className="text-sm font-medium text-slate">{label}</span>
          <div className="flex h-11 w-full items-center justify-center">
            {canLock ? (
              <button
                type="button"
                aria-pressed={locked}
                aria-label={lockName}
                onClick={onToggleLock}
                className={`flex h-11 w-full items-center justify-center gap-1 rounded-xl border-2 text-sm font-bold ${
                  locked ? "border-butter bg-butter" : "border-navy"
                }`}
              >
                <LockIcon open={!locked} />
                {locked ? "Unlock" : "Lock"}
              </button>
            ) : locked ? (
              <LockIcon />
            ) : null}
          </div>
          {locked ? (
            <p className="max-w-full truncate text-xs font-semibold">
              {lockedBy ? `by ${lockedBy}` : "Locked"}
            </p>
          ) : null}
        </div>
      </div>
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
  const landIndex = result.strip.length;
  const filler = result.strip[0] ?? result.ingredient;
  // Two trailing fillers keep the overshoot from showing an empty window.
  const rows = [...result.strip, result.ingredient, filler, filler];
  const restY = -landIndex * ROW_PX;
  const overshootY = restY - OVERSHOOT_PX;

  return (
    <motion.div
      data-testid="reel-strip"
      aria-hidden="true"
      className="absolute inset-x-0 top-0 w-full"
      initial={{ y: 0 }}
      animate={{ y: [0, overshootY, restY] }}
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
          className="flex w-full items-center gap-2"
          style={{ height: ROW_PX }}
        >
          <IngredientIcon
            className={{
              emoji: "text-6xl w-20 text-center",
              sprite: "size-20",
            }}
            ingredient={row}
          />
          <span className="min-w-0 flex-1 truncate text-left text-xl font-bold">
            {row.name}
          </span>
        </div>
      ))}
    </motion.div>
  );
}
