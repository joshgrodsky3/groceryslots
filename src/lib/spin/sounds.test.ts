import { describe, expect, it } from "vitest";
import { drawSound, type SoundName } from "@/lib/spin/sounds";

const RATE = 16000;
const NAMES: SoundName[] = ["notch", "pull", "tick", "land", "bell"];

/** Loudness of one frequency in a sound. */
function level(samples: Float32Array, hz: number): number {
  let re = 0;
  let im = 0;
  samples.forEach((sample, i) => {
    re += sample * Math.cos((2 * Math.PI * hz * i) / RATE);
    im += sample * Math.sin((2 * Math.PI * hz * i) / RATE);
  });
  return Math.hypot(re, im);
}

/** The loudest level between two frequencies. */
function band(samples: Float32Array, from: number, to: number): number {
  let loudest = 0;
  for (let hz = from; hz < to; hz += 20) {
    loudest = Math.max(loudest, level(samples, hz));
  }
  return loudest;
}

describe("drawSound", () => {
  it.each(NAMES)("draws %s with a full peak and a silent end", (name) => {
    const samples = drawSound(name, RATE);
    const peak = samples.reduce((max, s) => Math.max(max, Math.abs(s)), 0);
    expect(peak).toBeGreaterThan(0.9);
    expect(peak).toBeLessThanOrEqual(1);
    expect(Math.abs(samples[samples.length - 1])).toBeLessThan(0.001);
  });

  it.each(NAMES)("keeps %s from sounding shrill", (name) => {
    const samples = drawSound(name, RATE);
    expect(band(samples, 2000, 6000)).toBeLessThan(
      band(samples, 60, 1000) * 0.25,
    );
  });

  it.each([
    "pull",
    "land",
    "tick",
  ] as const)("leaves enough of %s for a phone speaker, which loses the lows", (name) => {
    const samples = drawSound(name, RATE);
    expect(band(samples, 350, 1500)).toBeGreaterThan(
      band(samples, 60, 350) * 0.15,
    );
  });

  it("is the same every time", () => {
    expect(drawSound("land", RATE)).toEqual(drawSound("land", RATE));
  });
});
