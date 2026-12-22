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
import { IngredientIcon } from "@/components/ingredient-icon";
import sprites from "@/lib/spin/sprites.json";
import {
  BUTTON_NAMES,
  type Ingredient,
  REEL_LABELS,
  type ReelKey,
  type ReelProps,
  type ReelResult,
  TEST_IDS,
} from "@/lib/spin/types";

/** One symbol in a reel. The middle one is the result. */
const ROW_PX = 148;
/** Symbols shown above and below the result, enough for a tall window. */
const SPARE_ROWS = 2;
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
    body = <Placeholder reel={reel} />;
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
    body = <Placeholder reel={reel} />;
  } else {
    body = (
      <RestingStrip
        result={result}
        alone={compact}
        nameTestId={TEST_IDS.reelName(reel)}
      />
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
        className={`relative w-full overflow-hidden ${compact ? "h-46" : "min-h-48 flex-1"}`}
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

/** Before the first pull: a "?" between two symbols, like an idle machine. */
function Placeholder({ reel }: { reel: ReelKey }) {
  const [above, below] = IDLE_SYMBOLS[reel];
  return (
    <Strip index={1}>
      <IdleSymbol name={above} />
      <div
        className="flex items-center justify-center"
        style={{ height: ROW_PX }}
      >
        <span
          aria-hidden="true"
          className="text-6xl font-bold leading-none text-cobalt/30"
        >
          ?
        </span>
      </div>
      <IdleSymbol name={below} />
    </Strip>
  );
}

const IDLE_SYMBOLS: Record<ReelKey, [string, string]> = {
  produce: ["Zucchini", "Butternut squash"],
  protein: ["Firm tofu", "Lamb chops"],
  wildcard: ["Dijon mustard", "Black beans"],
};

function IdleSymbol({ name }: { name: string }) {
  return (
    <div
      className="flex items-center justify-center opacity-25"
      style={{ height: ROW_PX }}
    >
      {/* biome-ignore lint/performance/noImgElement: small static SVGs */}
      <img
        alt=""
        aria-hidden="true"
        className="size-24"
        src={`/sprites/${(sprites as Record<string, string>)[name]}.svg`}
      />
    </div>
  );
}

/** Places row `index` in the middle of the window. */
function Strip({ index, children }: { index: number; children: ReactNode }) {
  return (
    <div
      className="absolute inset-x-0"
      style={{ top: `calc(50% - ${(index + 0.5) * ROW_PX}px)` }}
    >
      {children}
    </div>
  );
}

function Row({
  ingredient,
  nameTestId,
  className = "",
}: {
  ingredient: Ingredient;
  nameTestId?: string;
  className?: string;
}) {
  return (
    <div
      aria-hidden={nameTestId ? undefined : true}
      className={`flex w-full flex-col items-center justify-center gap-2 px-1 ${className}`}
      style={{ height: ROW_PX }}
    >
      <IngredientIcon
        className={{
          emoji: "flex size-24 shrink-0 items-center justify-center text-7xl",
          sprite: "size-24",
        }}
        ingredient={ingredient}
      />
      <span
        data-testid={nameTestId}
        className="line-clamp-2 h-11 w-full break-words text-center text-base font-bold leading-[22px]"
      >
        {ingredient.name}
      </span>
    </div>
  );
}

/**
 * The symbols on a reel, top to bottom: two spares, the result, the fillers
 * that roll past, two more spares.
 */
function reelRows(result: ReelResult, loops: number): Ingredient[] {
  const fillers = result.strip.length > 0 ? result.strip : [result.ingredient];
  const at = (i: number) => fillers[i % fillers.length];
  const last = fillers.length - 1;
  return [
    at(last),
    at(Math.max(0, last - 1)),
    result.ingredient,
    ...Array.from({ length: loops }, () => fillers).flat(),
    at(0),
    at(1),
  ];
}

/** A reel at rest: the result in the middle, its neighbors faded. */
function RestingStrip({
  result,
  alone,
  nameTestId,
}: {
  result: ReelResult;
  /** Hide the neighbors, for the short cooking window. */
  alone: boolean;
  nameTestId: string;
}) {
  const rows = reelRows(result, 1).slice(0, SPARE_ROWS * 2 + 1);
  return (
    <Strip index={SPARE_ROWS}>
      {rows.map((row, position) => (
        <Row
          // biome-ignore lint/suspicious/noArrayIndexKey: rows never reorder
          key={position}
          ingredient={row}
          nameTestId={position === SPARE_ROWS ? nameTestId : undefined}
          className={
            position === SPARE_ROWS ? "" : alone ? "invisible" : "opacity-30"
          }
        />
      ))}
    </Strip>
  );
}

/** Rows roll downward and stop with the result in the middle. */
function ScrollingStrip({
  result,
  spinMs,
  onSettled,
}: {
  result: ReelResult;
  spinMs: number;
  onSettled: () => void;
}) {
  // A longer spin travels further, so every reel moves at about the same speed.
  const rows = reelRows(result, Math.max(1, Math.round(spinMs / 1500)));
  // Offsets are relative to the resting place of the result.
  const startY = -(rows.length - 1 - SPARE_ROWS * 2) * ROW_PX;

  return (
    <Strip index={SPARE_ROWS}>
      <motion.div
        data-testid="reel-strip"
        aria-hidden="true"
        initial={{ y: startY }}
        animate={{ y: [startY, OVERSHOOT_PX, 0] }}
        transition={{
          duration: spinMs / 1000,
          times: [0, 0.88, 1],
          ease: [[0.3, 0.1, 0.4, 1], "easeInOut"],
        }}
        onAnimationComplete={() => onSettled()}
      >
        {rows.map((row, position) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: rows never reorder
          <Row key={position} ingredient={row} />
        ))}
      </motion.div>
    </Strip>
  );
}
