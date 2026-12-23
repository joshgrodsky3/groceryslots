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
import { type StripItem, WAITING_FILLER } from "@/lib/spin/filler";
import sprites from "@/lib/spin/sprites.json";
import {
  BUTTON_NAMES,
  REEL_LABELS,
  type ReelKey,
  type ReelProps,
  type ReelResult,
  STRIP_LENGTH,
  TEST_IDS,
} from "@/lib/spin/types";

/** One symbol in a reel. The middle one is the result. */
const ROW_PX = 148;
/** Symbols shown above and below the result, enough for a tall window. */
const SPARE_ROWS = 2;
/** How far the strip overshoots its resting place before settling back. */
const OVERSHOOT_PX = 14;
/** Share of spinMs spent travelling; the rest settles the overshoot. */
const TRAVEL_SHARE = 0.88;
/** A reel pulled from rest builds up speed. */
const START_EASE = [0.3, 0.1, 0.4, 1] as const;
/** One already rolling while the server answered must not slow down first. */
const HANDOVER_EASE = [0.25, 0.3, 0.4, 1] as const;
const HANDOVER_SLOPE = HANDOVER_EASE[1] / HANDOVER_EASE[0];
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
  waiting,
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
  // The server has not answered yet, so there is nothing to land on: loop instead.
  const isWaiting = waiting && !locked;
  const useLoop = isWaiting && !reduce;
  // Remembered across the handover, so the landing strip starts at speed.
  const rolled = useRef(false);
  useEffect(() => {
    if (useLoop) rolled.current = true;
    else if (!spinning) rolled.current = false;
  }, [useLoop, spinning]);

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
  if (useLoop) {
    body = (
      <WaitingStrip
        items={result?.strip.length ? result.strip : WAITING_FILLER[reel]}
        spinMs={spinMs}
      />
    );
  } else if (result === null || isWaiting) {
    // Also reduced motion while waiting: the old result must not look like the new one.
    body = <Placeholder reel={reel} />;
  } else if (useStrip) {
    body = (
      <ScrollingStrip
        key={keyFor(result)}
        reel={reel}
        result={result}
        spinMs={spinMs}
        fromWaiting={rolled.current}
        onSettled={settle}
      />
    );
  } else if (pending) {
    body = <Placeholder reel={reel} />;
  } else {
    body = (
      <RestingStrip
        reel={reel}
        result={result}
        alone={compact}
        nameTestId={TEST_IDS.reelName(reel)}
      />
    );
  }

  const label = REEL_LABELS[reel];
  const lockName = locked ? BUTTON_NAMES.unlock(reel) : BUTTON_NAMES.lock(reel);

  // Solo locks are yours too.
  const yours = locked && (!lockedBy || lockedBy === "you");

  return (
    <section
      data-testid={TEST_IDS.reel(reel)}
      aria-label={label}
      className="relative flex min-w-0 flex-1 flex-col"
    >
      <div className="reel-recess flex flex-1 flex-col px-0.5 py-1.5 sm:px-1.5">
        <div
          className={`reel-face @container relative w-full overflow-hidden rounded-md ${compact ? "h-46" : "min-h-48 flex-1"}`}
        >
          {body}
          <div
            aria-hidden="true"
            className="reel-shade pointer-events-none absolute inset-0"
          />
          {locked && !compact ? (
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute inset-0 rounded-md ring-3 ring-inset ${yours ? "ring-(--red-mid)" : "ring-(--ink-strong)"}`}
            />
          ) : null}
        </div>
      </div>

      {compact ? null : (
        <div className="flex h-11 items-center justify-center px-0.5 pt-0.5 sm:px-1.5">
          {locked ? (
            <p
              className={`flex h-8 w-full max-w-36 items-center justify-center gap-0.5 rounded-lg px-0.5 text-xs font-bold sm:text-[13px] [&>svg]:size-3.5 sm:[&>svg]:size-5 ${yours ? "hold-yours" : "hold-theirs"}`}
            >
              <LockIcon />
              <span className="sr-only">
                {lockedBy ? `Locked by ${lockedBy}` : "Locked"}
              </span>
              <span aria-hidden="true" className="min-w-0 truncate">
                {lockedBy === "you" ? "You" : (lockedBy ?? "Locked")}
              </span>
            </p>
          ) : (
            <span
              aria-hidden="true"
              className={`flex h-8 w-full max-w-36 items-center justify-center rounded-lg ${canLock ? "hold" : "hold-socket"}`}
            >
              {canLock ? <LockIcon open /> : null}
            </span>
          )}
        </div>
      )}

      {canLock ? (
        // The whole column is the control.
        <button
          type="button"
          aria-pressed={locked}
          aria-label={lockName}
          onClick={onToggleLock}
          className="reel-toggle absolute inset-0"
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
          className="text-6xl font-bold leading-none text-(--gold-edge)/70"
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
        className={ICON.sprite}
        src={`/sprites/${(sprites as Record<string, string>)[name]}.svg`}
      />
    </div>
  );
}

/** Sized from the reel's width: three of them share a phone. */
const ICON = {
  emoji:
    "flex size-[min(6rem,82cqw)] shrink-0 items-center justify-center text-[length:min(4.5rem,62cqw)]",
  sprite: "size-[min(6rem,82cqw)]",
};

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
  item,
  nameTestId,
  className = "",
}: {
  item: StripItem;
  nameTestId?: string;
  className?: string;
}) {
  return (
    <div
      aria-hidden={nameTestId ? undefined : true}
      className={`flex w-full flex-col items-center justify-center gap-2 ${className}`}
      style={{ height: ROW_PX }}
    >
      <IngredientIcon className={ICON} ingredient={item} />
      {/* Side room only where the reel can spare it: the narrowest need every pixel. */}
      <span
        data-testid={nameTestId}
        className="line-clamp-2 h-[2.5em] w-full px-[clamp(0px,100cqw_-_76px,4px)] break-words text-balance text-center text-[length:clamp(11px,13cqw,17px)] font-bold leading-tight"
      >
        {item.name}
      </span>
    </div>
  );
}

/**
 * The symbols on a reel, top to bottom: two spares, the result, the fillers
 * that roll past, two more spares.
 */
function reelRows(
  reel: ReelKey,
  result: ReelResult,
  loops: number,
): StripItem[] {
  // A restored round has no strip, and three copies of one thing look broken.
  const fillers: readonly StripItem[] =
    result.strip.length > 0
      ? result.strip
      : WAITING_FILLER[reel].filter(
          (item) => item.name !== result.ingredient.name,
        );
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
  reel,
  result,
  alone,
  nameTestId,
}: {
  reel: ReelKey;
  result: ReelResult;
  /** Hide the neighbors, for the short cooking window. */
  alone: boolean;
  nameTestId: string;
}) {
  const rows = reelRows(reel, result, 1).slice(0, SPARE_ROWS * 2 + 1);
  return (
    <Strip index={SPARE_ROWS}>
      {rows.map((row, position) => (
        <Row
          // biome-ignore lint/suspicious/noArrayIndexKey: rows never reorder
          key={position}
          item={row}
          nameTestId={position === SPARE_ROWS ? nameTestId : undefined}
          className={
            position === SPARE_ROWS ? "" : alone ? "invisible" : "opacity-30"
          }
        />
      ))}
    </Strip>
  );
}

/** A longer spin travels further, so every reel moves at about the same speed. */
const loopsFor = (spinMs: number) => Math.max(1, Math.round(spinMs / 1500));

/** Rows roll downward in an endless loop until the result arrives. */
function WaitingStrip({
  items,
  spinMs,
}: {
  items: readonly StripItem[];
  spinMs: number;
}) {
  const count = items.length;
  // One loop plus a window's worth, so jumping back to the start is invisible.
  const rows = Array.from(
    { length: count + SPARE_ROWS * 2 + 1 },
    (_, i) => items[i % count],
  );
  // Match the speed the landing strip starts at, so the handover does not jerk.
  const travelPx = loopsFor(spinMs) * STRIP_LENGTH * ROW_PX + OVERSHOOT_PX;
  const pxPerSecond =
    (HANDOVER_SLOPE * travelPx) / ((TRAVEL_SHARE * spinMs) / 1000);

  return (
    <Strip index={count + SPARE_ROWS}>
      <motion.div
        data-testid="reel-waiting"
        aria-hidden="true"
        initial={{ y: 0 }}
        animate={{ y: count * ROW_PX }}
        transition={{
          duration: (count * ROW_PX) / pxPerSecond,
          ease: "linear",
          repeat: Number.POSITIVE_INFINITY,
        }}
      >
        {rows.map((row, position) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: rows never reorder
          <Row key={position} item={row} />
        ))}
      </motion.div>
    </Strip>
  );
}

/** Rows roll downward and stop with the result in the middle. */
function ScrollingStrip({
  reel,
  result,
  spinMs,
  fromWaiting,
  onSettled,
}: {
  reel: ReelKey;
  result: ReelResult;
  spinMs: number;
  fromWaiting: boolean;
  onSettled: () => void;
}) {
  const rows = reelRows(reel, result, loopsFor(spinMs));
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
          times: [0, TRAVEL_SHARE, 1],
          ease: [fromWaiting ? HANDOVER_EASE : START_EASE, "easeInOut"],
        }}
        onAnimationComplete={() => onSettled()}
      >
        {rows.map((row, position) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: rows never reorder
          <Row key={position} item={row} />
        ))}
      </motion.div>
    </Strip>
  );
}
