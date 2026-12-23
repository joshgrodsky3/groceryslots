/**
 * The sounds of a mechanical slot machine, worked out as raw samples. Each is a
 * short burst of noise (the hit) plus a few dying resonances (the metal and wood
 * it hits). Plain tones sound like an arcade game.
 */

export type SoundName = "notch" | "pull" | "tick" | "land" | "bell";

/** One resonance: pitch, how long it rings (seconds to fade by 1/e), loudness. */
type Mode = readonly [hz: number, ring: number, level: number];

/** Deterministic noise, so a sound is the same on every phone and in tests. */
function makeNoise(seed: number): () => number {
  let state = seed;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2147483648 - 1;
  };
}

/** Adds something being struck: a noise burst below `cutoff`, and its resonances. */
function strike(
  out: Float32Array,
  rate: number,
  at: number,
  level: number,
  modes: readonly Mode[],
  noise: { cutoff: number; ring: number; level: number; seed: number },
): void {
  const first = Math.round(at * rate);
  const random = makeNoise(noise.seed);
  const smooth = 1 - Math.exp((-2 * Math.PI * noise.cutoff) / rate);
  const fade = Math.exp(-1 / (noise.ring * rate));
  // Each resonance follows from its last two samples, which is far quicker on a
  // phone than a sine and an exponential per sample.
  const rings = modes.map(([hz, ring, loud]) => {
    const decay = Math.exp(-1 / (ring * rate));
    const turn = (2 * Math.PI * hz) / rate;
    return {
      a: 2 * decay * Math.cos(turn),
      b: decay * decay,
      now: 0,
      next: loud * decay * Math.sin(turn),
    };
  });
  const attack = 0.001 * rate;
  let low = 0;
  let lower = 0;
  let hit = noise.level;
  for (let i = first; i < out.length; i++) {
    // Two gentle low-pass steps keep the hiss out.
    low += smooth * (random() - low);
    lower += smooth * (low - lower);
    let sample = hit * lower;
    hit *= fade;
    for (const ring of rings) {
      sample += ring.now;
      const after = ring.a * ring.next - ring.b * ring.now;
      ring.now = ring.next;
      ring.next = after;
    }
    // A 1 ms attack, so nothing starts with a digital snap.
    out[i] += level * sample * Math.min(1, (i - first) / attack);
  }
}

/** The body of the machine. Weight comes from the low modes; phones play the upper ones. */
const CABINET: readonly Mode[] = [
  [92, 0.07, 0.9],
  [148, 0.06, 1],
  [233, 0.045, 0.9],
  [371, 0.028, 0.6],
  [590, 0.014, 0.25],
];
const PAWL: readonly Mode[] = [
  [265, 0.012, 0.8],
  [430, 0.008, 0.7],
  [760, 0.004, 0.35],
];
const RATCHET: readonly Mode[] = [
  [310, 0.014, 0.8],
  [545, 0.009, 0.6],
  [980, 0.005, 0.3],
];
/** A bell's overtones are not a neat scale, which is what makes it a bell. */
const BELL: readonly Mode[] = [
  [262, 0.5, 0.45],
  [523, 0.42, 1],
  [622, 0.3, 0.4],
  [785, 0.22, 0.3],
  [1053, 0.16, 0.25],
  [1440, 0.08, 0.1],
];

const SECONDS: Record<SoundName, number> = {
  notch: 0.06,
  pull: 0.42,
  tick: 0.055,
  land: 0.32,
  bell: 1.5,
};

const DRAW: Record<SoundName, (out: Float32Array, rate: number) => void> = {
  notch: (out, rate) =>
    strike(out, rate, 0, 1, RATCHET, {
      cutoff: 1800,
      ring: 0.004,
      level: 2.2,
      seed: 11,
    }),
  // The catch lets go, the arm hits its stop, then the spring settles.
  pull: (out, rate) => {
    strike(out, rate, 0, 0.4, RATCHET, {
      cutoff: 1600,
      ring: 0.005,
      level: 2.2,
      seed: 21,
    });
    strike(out, rate, 0.055, 1, CABINET, {
      cutoff: 850,
      ring: 0.022,
      level: 3.2,
      seed: 22,
    });
    for (const [at, level] of [
      [0.15, 0.2],
      [0.2, 0.13],
      [0.238, 0.08],
    ]) {
      strike(out, rate, at, level, RATCHET, {
        cutoff: 1300,
        ring: 0.005,
        level: 2,
        seed: 23,
      });
    }
  },
  tick: (out, rate) =>
    strike(out, rate, 0, 1, PAWL, {
      cutoff: 1100,
      ring: 0.006,
      level: 3,
      seed: 31,
    }),
  // The reel drops into its stop and bounces once.
  land: (out, rate) => {
    strike(out, rate, 0, 1, CABINET, {
      cutoff: 1000,
      ring: 0.014,
      level: 3.4,
      seed: 41,
    });
    strike(out, rate, 0.062, 0.3, CABINET, {
      cutoff: 800,
      ring: 0.01,
      level: 2.6,
      seed: 42,
    });
  },
  // Two taps of the bell on top of the cabinet.
  bell: (out, rate) => {
    const tap = { cutoff: 1500, ring: 0.004, level: 0.8 };
    strike(out, rate, 0, 0.8, BELL, { ...tap, seed: 51 });
    strike(out, rate, 0.17, 1, BELL, { ...tap, seed: 52 });
  },
};

/** The samples of a sound, with its loudest point at 1 and a clean end. */
export function drawSound(name: SoundName, rate: number): Float32Array {
  const out = new Float32Array(Math.round(SECONDS[name] * rate));
  DRAW[name](out, rate);
  let peak = 0;
  for (const sample of out) peak = Math.max(peak, Math.abs(sample));
  const fade = Math.round(0.008 * rate);
  for (let i = 0; i < out.length; i++) {
    out[i] *= Math.min(1, (out.length - 1 - i) / fade) / (peak || 1);
  }
  return out;
}
