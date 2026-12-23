import { STRIP_LENGTH } from "@/lib/spin/types";

/** How a reel moves over time, shared by the animation and the ticking sound. */

/** Share of spinMs spent travelling; the rest settles the overshoot. */
export const TRAVEL_SHARE = 0.88;
/** A reel pulled from rest builds up speed. */
export const START_EASE = [0.3, 0.1, 0.4, 1] as const;
/** One already rolling while the server answered must not slow down first. */
export const HANDOVER_EASE = [0.25, 0.3, 0.4, 1] as const;
export const HANDOVER_SLOPE = HANDOVER_EASE[1] / HANDOVER_EASE[0];

/** A longer spin travels further, so every reel moves at about the same speed. */
export const loopsFor = (spinMs: number) =>
  Math.max(1, Math.round(spinMs / 1500));

/** Seconds from the start, and which reel: one symbol going by. */
export type Tick = { at: number; reel: number };
/** The nth tick, or undefined when the reels have stopped. */
export type Ticks = (n: number) => Tick | undefined;

/** One coordinate of a cubic-bezier easing curve, from 0 to 1. */
const bezier = (p1: number, p2: number, t: number) =>
  3 * (1 - t) ** 2 * t * p1 + 3 * (1 - t) * t ** 2 * p2 + t ** 3;

/** When the curve reaches `progress`, as a share of its duration. */
function timeAt(
  [x1, y1, x2, y2]: readonly [number, number, number, number],
  progress: number,
): number {
  let low = 0;
  let high = 1;
  for (let i = 0; i < 24; i++) {
    const middle = (low + high) / 2;
    if (bezier(y1, y2, middle) < progress) low = middle;
    else high = middle;
  }
  return bezier(x1, x2, high);
}

/** A tick per symbol while the server is still picking: steady and endless. */
export function waitingTicks(
  reels: readonly number[],
  spinMs: readonly number[],
): Ticks {
  if (reels.length === 0) return () => undefined;
  const [first] = reels;
  const perSecond =
    (HANDOVER_SLOPE * loopsFor(spinMs[first]) * STRIP_LENGTH * 1000) /
    (TRAVEL_SHARE * spinMs[first]);
  // The reels take turns, so they rattle instead of hitting together.
  return (n) => ({
    at: (n + 1) / (perSecond * reels.length),
    reel: reels[n % reels.length],
  });
}

/** A tick per symbol that rolls past, slowing down with each reel. */
export function landingTicks(
  reels: readonly number[],
  spinMs: readonly number[],
  fromWaiting: boolean,
): Ticks {
  const ease = fromWaiting ? HANDOVER_EASE : START_EASE;
  const ticks = reels
    .flatMap((reel) => {
      const rows = loopsFor(spinMs[reel]) * STRIP_LENGTH;
      const seconds = (TRAVEL_SHARE * spinMs[reel]) / 1000;
      return Array.from({ length: rows }, (_, i) => ({
        at: timeAt(ease, (i + 1) / rows) * seconds,
        reel,
      }));
    })
    .sort((a, b) => a.at - b.at);
  return (n) => ticks[n];
}
