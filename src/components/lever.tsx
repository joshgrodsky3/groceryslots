"use client";

import {
  animate,
  useMotionValue,
  useMotionValueEvent,
  useReducedMotion,
} from "motion/react";
import { type PointerEvent, useEffect, useId, useRef } from "react";
import {
  dragProgress,
  isArmed,
  LEVER,
  leverPose,
  notchAt,
  releaseOutcome,
} from "@/lib/spin/lever";
import { GOLD, RED } from "@/lib/spin/palette";

/** The one size to change: width per breakpoint. Height follows the view box. */
export const LEVER_WIDTH = "w-11 min-[360px]:w-12 sm:w-16";

/** An `engaged` this soon after our own onPull was caused by it, so it is not replayed. */
const OWN_PULL_MS = 1000;

const RETURN_SPRING = { type: "spring", stiffness: 500, damping: 28 } as const;

const { pivot, ballX, radius } = LEVER;
const REST = leverPose(0);

type Drag = {
  pointerId: number;
  startX: number;
  startY: number;
  startProgress: number;
  /** Furthest the pointer has strayed, to tell a tap from a drag. */
  furthest: number;
  /** Rendered px per view unit. */
  scale: number;
  /** Notches already clicked past. */
  notch: number;
};

type LeverProps = {
  onPull: () => void;
  /** Called at each notch on the way down, while dragging. */
  onNotch?: () => void;
  disabled: boolean;
  /** true while a spin is running, however it was started. */
  engaged: boolean;
};

/**
 * A pull-down lever for pointers only. It is hidden from assistive tech on
 * purpose: the "Pull the lever" button is the keyboard and screen-reader control.
 */
export function Lever({ onPull, onNotch, disabled, engaged }: LeverProps) {
  const reduce = useReducedMotion() === true;
  const id = useId();
  const progress = useMotionValue(0);
  const drag = useRef<Drag | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  const arm = useRef<SVGGElement>(null);
  const ball = useRef<SVGGElement>(null);
  const glow = useRef<SVGGElement>(null);
  const wasEngaged = useRef(engaged);
  const ownPullAt = useRef(Number.NEGATIVE_INFINITY);

  // Written straight to the DOM so a drag never waits on a React render.
  useMotionValueEvent(progress, "change", (value) => {
    const { ballY, scale } = leverPose(value);
    for (const line of arm.current?.children ?? []) {
      line.setAttribute("y2", String(ballY));
    }
    ball.current?.setAttribute(
      "transform",
      `translate(${ballX} ${ballY}) scale(${scale})`,
    );
    const armed = drag.current !== null && isArmed(value);
    glow.current?.setAttribute("opacity", armed ? "1" : "0");
  });

  function springBack() {
    glow.current?.setAttribute("opacity", "0");
    animate(progress, 0, reduce ? { duration: 0.08 } : RETURN_SPRING);
  }

  function quickPull() {
    const down = animate(progress, 1, {
      duration: reduce ? 0.08 : 0.2,
      ease: "easeIn",
    });
    // A grab stops the animation, so only return if the lever is still ours.
    down.then(() => {
      if (drag.current === null) springBack();
    });
  }

  // A spin started elsewhere (the button) still moves the lever.
  // biome-ignore lint/correctness/useExhaustiveDependencies: only a change of `engaged` should replay the pull
  useEffect(() => {
    const started = engaged && !wasEngaged.current;
    wasEngaged.current = engaged;
    const own = performance.now() - ownPullAt.current < OWN_PULL_MS;
    if (started && !own && drag.current === null) quickPull();
  }, [engaged]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: only becoming disabled cancels a drag
  useEffect(() => {
    if (!disabled || drag.current === null) return;
    drag.current = null;
    springBack();
  }, [disabled]);

  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    // Touch and pen contact report button 0, like the primary mouse button.
    if (disabled || engaged || drag.current || event.button !== 0) return;
    const width = svg.current?.getBoundingClientRect().width ?? 0;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    progress.stop();
    drag.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startProgress: progress.get(),
      furthest: 0,
      scale: width / LEVER.width,
      notch: notchAt(progress.get()),
    };
  }

  /** Moves the ball under the pointer; returns null for any other pointer. */
  function follow(event: PointerEvent<HTMLDivElement>): Drag | null {
    const current = drag.current;
    if (current === null || current.pointerId !== event.pointerId) return null;
    const dy = event.clientY - current.startY;
    current.furthest = Math.max(
      current.furthest,
      Math.hypot(event.clientX - current.startX, dy),
    );
    progress.set(dragProgress(current.startProgress, dy, current.scale));
    const notch = notchAt(progress.get());
    if (notch > current.notch) onNotch?.();
    current.notch = notch;
    return current;
  }

  // Pulls on release only: iOS unlocks sound from pointerup, not pointermove.
  function handlePointerUp(event: PointerEvent<HTMLDivElement>) {
    const current = follow(event);
    if (current === null) return;
    drag.current = null;
    const outcome = releaseOutcome(progress.get(), current.furthest);
    // The button may have started a spin while the lever was held.
    if (outcome === "return" || engaged) {
      springBack();
      return;
    }
    if (outcome === "tap") quickPull();
    else springBack();
    ownPullAt.current = performance.now();
    onPull();
  }

  /** pointercancel and lost capture: put the lever back without pulling. */
  function handleAbort(event: PointerEvent<HTMLDivElement>) {
    if (drag.current?.pointerId !== event.pointerId) return;
    drag.current = null;
    springBack();
  }

  const paint = (name: string) => `url(#${id}-${name})`;

  return (
    // Only this box blocks scrolling and selection; the page around it behaves as usual.
    <div
      data-testid="lever"
      aria-hidden="true"
      onPointerDown={handlePointerDown}
      onPointerMove={follow}
      onPointerUp={handlePointerUp}
      onPointerCancel={handleAbort}
      onLostPointerCapture={handleAbort}
      onContextMenu={(event) => event.preventDefault()}
      // Dimmed by darkening: see-through red turns purple on the cobalt.
      className={`${LEVER_WIDTH} shrink-0 touch-none select-none [-webkit-tap-highlight-color:transparent] [-webkit-touch-callout:none] ${
        disabled
          ? "cursor-default brightness-[0.7] saturate-[0.55]"
          : "cursor-grab active:cursor-grabbing"
      }`}
    >
      <svg
        ref={svg}
        aria-hidden="true"
        focusable="false"
        viewBox={`0 0 ${LEVER.width} ${LEVER.height}`}
        className="pointer-events-none block h-auto w-full overflow-visible drop-shadow-[0_3px_3px_rgb(0_0_0/0.28)]"
      >
        <defs>
          {/* Banded light and dark stripes are what make flat gold read as polished. */}
          <linearGradient id={`${id}-barrel`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={GOLD.dark} />
            <stop offset="0.22" stopColor={GOLD.shine} />
            <stop offset="0.42" stopColor={GOLD.light} />
            <stop offset="0.72" stopColor={GOLD.mid} />
            <stop offset="0.88" stopColor={GOLD.dark} />
            <stop offset="1" stopColor={GOLD.light} />
          </linearGradient>
          <radialGradient id={`${id}-knob`} cx="0.36" cy="0.3" r="0.8">
            <stop offset="0" stopColor={GOLD.shine} />
            <stop offset="0.35" stopColor={GOLD.light} />
            <stop offset="0.75" stopColor={GOLD.mid} />
            <stop offset="1" stopColor={GOLD.dark} />
          </radialGradient>
          <radialGradient id={`${id}-ball`} cx="0.38" cy="0.32" r="0.7">
            <stop offset="0" stopColor={RED.light} />
            <stop offset="0.55" stopColor={RED.mid} />
            <stop offset="1" stopColor={RED.dark} />
          </radialGradient>
          <radialGradient id={`${id}-glow`}>
            <stop offset="0.55" stopColor={RED.light} stopOpacity="0.95" />
            <stop offset="1" stopColor={GOLD.light} stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Mount: wall plate, barrel and collar. Its left edge meets the cabinet. */}
        <g stroke={GOLD.edge} strokeWidth="0.6" fill={paint("barrel")}>
          <rect x="0.3" y="67" width="5" height="42" rx="1.5" />
          <rect x="5" y="75" width="15" height="26" rx="1" />
          <rect x="18" y="72.5" width="5.5" height="31" rx="2.5" />
        </g>

        {/* Arm: stacked strokes shade a round rod at any angle. */}
        <g ref={arm} strokeLinecap="round">
          {[
            { stroke: GOLD.edge, width: 7, shift: 0 },
            { stroke: GOLD.mid, width: 5.8, shift: 0 },
            { stroke: GOLD.light, width: 3.2, shift: -0.6 },
            { stroke: GOLD.shine, width: 1.1, shift: -1.1 },
          ].map((layer) => (
            <line
              key={layer.stroke}
              x1={pivot.x + layer.shift}
              y1={pivot.y}
              x2={ballX + layer.shift}
              y2={REST.ballY}
              stroke={layer.stroke}
              strokeWidth={layer.width}
            />
          ))}
        </g>

        <circle
          cx={pivot.x}
          cy={pivot.y}
          r="7"
          fill={paint("knob")}
          stroke={GOLD.edge}
          strokeWidth="0.6"
        />
        <circle cx={pivot.x} cy={pivot.y} r="2.2" fill={GOLD.dark} />

        <g ref={ball} transform={`translate(${ballX} ${REST.ballY})`}>
          {/* Lit while letting go would pull. */}
          <g ref={glow} opacity="0">
            <circle r={radius * 1.6} fill={paint("glow")} />
          </g>
          <circle r={radius} fill={paint("ball")} />
          {/* Gold ferrule light reflected on the underside, then the gloss. */}
          <path
            d="M -9 6 Q 0 13.5 9 6"
            fill="none"
            stroke={RED.shine}
            strokeOpacity="0.35"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          <ellipse
            cx="-4.2"
            cy="-5.6"
            rx="5"
            ry="3.4"
            transform="rotate(-35 -4.2 -5.6)"
            fill={RED.shine}
            opacity="0.75"
          />
          <circle cx="-5.2" cy="-6.2" r="1.6" fill="#fff" />
        </g>
      </svg>
    </div>
  );
}
