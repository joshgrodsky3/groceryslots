import { describe, expect, it } from "vitest";
import {
  clamp,
  dragProgress,
  isArmed,
  LEVER,
  leverPose,
  NOTCHES,
  notchAt,
  PULL_THRESHOLD,
  releaseOutcome,
  TAP_SLOP_PX,
} from "./lever";

const TRAVEL = LEVER.endY - LEVER.restY;

describe("clamp", () => {
  it("holds a value inside its bounds", () => {
    expect(clamp(-1, 0, 1)).toBe(0);
    expect(clamp(0.4, 0, 1)).toBe(0.4);
    expect(clamp(2, 0, 1)).toBe(1);
  });
});

describe("dragProgress", () => {
  it("follows the finger 1:1 at any rendered scale", () => {
    for (const scale of [1, 4 / 3]) {
      const progress = dragProgress(0, 40, scale);
      const movedPx = (leverPose(progress).ballY - LEVER.restY) * scale;
      expect(movedPx).toBeCloseTo(40);
    }
  });

  it("clamps at both ends", () => {
    expect(dragProgress(0, -50, 1)).toBe(0);
    expect(dragProgress(0, 999, 1)).toBe(1);
  });

  it("starts from where the ball was grabbed", () => {
    expect(dragProgress(0.5, TRAVEL * 0.25, 1)).toBeCloseTo(0.75);
  });

  it("stays put when the lever has no size", () => {
    expect(dragProgress(0, 100, 0)).toBe(0);
  });
});

describe("releaseOutcome", () => {
  it("treats a still press as a tap", () => {
    expect(releaseOutcome(0, 0)).toBe("tap");
    expect(releaseOutcome(0, TAP_SLOP_PX)).toBe("tap");
  });

  it("pulls only from the threshold on", () => {
    expect(releaseOutcome(PULL_THRESHOLD - 0.01, 80)).toBe("return");
    expect(releaseOutcome(PULL_THRESHOLD, 80)).toBe("pull");
    expect(isArmed(PULL_THRESHOLD)).toBe(true);
  });

  it("does not call a drag that came back a tap", () => {
    expect(releaseOutcome(0, 60)).toBe("return");
  });
});

describe("leverPose", () => {
  it("swings from above the pivot to below it", () => {
    expect(leverPose(0).ballY).toBeLessThan(LEVER.pivot.y);
    expect(leverPose(0.5).ballY).toBe(LEVER.pivot.y);
    expect(leverPose(1).ballY).toBeGreaterThan(LEVER.pivot.y);
  });

  it("swells the ball mid-swing only", () => {
    expect(leverPose(0).scale).toBe(1);
    expect(leverPose(1).scale).toBeCloseTo(1);
    expect(leverPose(0.5).scale).toBeGreaterThan(1.2);
  });

  it("keeps the ball inside the view, bounce included", () => {
    for (const progress of [-1, 0, 0.5, 1, 2]) {
      const { ballY, scale } = leverPose(progress);
      const radius = LEVER.radius * scale;
      expect(ballY - radius).toBeGreaterThanOrEqual(0);
      expect(ballY + radius).toBeLessThanOrEqual(LEVER.height);
      expect(LEVER.ballX + radius).toBeLessThanOrEqual(LEVER.width);
    }
  });
});

describe("notchAt", () => {
  it("counts up to the point where letting go pulls, then stops", () => {
    expect(notchAt(0)).toBe(0);
    expect(notchAt(PULL_THRESHOLD - 0.01)).toBe(NOTCHES - 1);
    expect(notchAt(PULL_THRESHOLD)).toBe(NOTCHES);
    expect(notchAt(1)).toBe(NOTCHES);
  });
});
