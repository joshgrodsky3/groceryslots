/**
 * Maths of the pull lever. Progress is 0 at rest (ball up) and 1 fully pulled.
 * Lengths are in SVG view units, so one CSS width scales the whole lever.
 */

export const LEVER = {
  width: 48,
  height: 176,
  /** Where the arm turns, inside the mount. */
  pivot: { x: 15, y: 88 },
  /** The ball only moves vertically; it leans out from the pivot. */
  ballX: 31,
  restY: 24,
  endY: 152,
  radius: 13,
} as const;

/** Release at or past this progress to pull. */
export const PULL_THRESHOLD = 0.65;
/** Clicks felt between rest and the pull. */
export const NOTCHES = 4;
/** A press that never strays further than this (CSS px) is a tap. */
export const TAP_SLOP_PX = 8;
/** How much bigger the ball looks mid-swing, when it is nearest the viewer. */
const SWELL = 0.24;
/** The return spring may bounce this far past rest without leaving the view. */
const BOUNCE = 0.08;

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Progress after the finger moved `dyPx` down from where it pressed.
 * `pxPerUnit` is the rendered scale, which keeps the ball 1:1 under the finger.
 */
export function dragProgress(
  startProgress: number,
  dyPx: number,
  pxPerUnit: number,
): number {
  if (pxPerUnit <= 0) return clamp(startProgress, 0, 1);
  const travelPx = (LEVER.endY - LEVER.restY) * pxPerUnit;
  return clamp(startProgress + dyPx / travelPx, 0, 1);
}

export function isArmed(progress: number): boolean {
  return progress >= PULL_THRESHOLD;
}

/** Notches passed so far. The last one is the point where letting go will pull. */
export function notchAt(progress: number): number {
  return Math.min(NOTCHES, Math.floor((progress / PULL_THRESHOLD) * NOTCHES));
}

/** What letting go means: a tap, a real pull, or nothing. */
export function releaseOutcome(
  progress: number,
  furthestPx: number,
): "tap" | "pull" | "return" {
  if (furthestPx <= TAP_SLOP_PX) return "tap";
  return isArmed(progress) ? "pull" : "return";
}

/** Ball position and size at a given progress; the arm runs from the pivot to (ballX, ballY). */
export function leverPose(progress: number): { ballY: number; scale: number } {
  const p = clamp(progress, -BOUNCE, 1 + BOUNCE);
  return {
    ballY: LEVER.restY + p * (LEVER.endY - LEVER.restY),
    scale: 1 + SWELL * Math.sin(Math.PI * clamp(p, 0, 1)),
  };
}
