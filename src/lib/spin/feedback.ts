import { drawSound, type SoundName } from "@/lib/spin/sounds";
import type { Feedback } from "@/lib/spin/types";

/** localStorage key holding the mute flag: "1" muted, "0" unmuted. */
export const MUTED_STORAGE_KEY = "grocery-slots:muted";

/** Narrow shapes for the parts of the Web Audio API this module uses. */
type AudioNodeLike = {
  connect: (destination: AudioNodeLike) => void;
};

type BufferLike = { getChannelData: (channel: number) => Float32Array };

type SourceLike = AudioNodeLike & {
  buffer: BufferLike | null;
  playbackRate: { value: number };
  start: (when: number) => void;
};

type AudioContextLike = {
  state: string;
  currentTime: number;
  sampleRate: number;
  destination: AudioNodeLike;
  resume: () => Promise<void>;
  createBuffer: (channels: number, length: number, rate: number) => BufferLike;
  createBufferSource: () => SourceLike;
  createGain: () => AudioNodeLike & { gain: { value: number } };
};

type AudioContextConstructor = new () => AudioContextLike;

type AudioGlobals = {
  AudioContext?: AudioContextConstructor;
  webkitAudioContext?: AudioContextConstructor;
};

/** Loudness of each sound. Ticks are quiet, because dozens overlap while three reels turn. */
const LEVEL: Record<SoundName, number> = {
  notch: 0.16,
  pull: 0.55,
  tick: 0.08,
  land: 0.5,
  bell: 0.08,
};
/** Each reel stops a little deeper than the last, so the final one lands hardest. */
const LAND_SPEEDS = [1.08, 1, 0.9];
/** The reels are not quite identical, and neither are two ticks in a row. */
const TICK_SPEEDS = [1, 0.93, 1.07];
const TICK_WOBBLE = [0, 0.04, -0.03, 0.02, -0.05];

/** Ticks are queued this far ahead, topped up more often than they run out. */
const TICK_AHEAD_S = 0.12;
const TICK_CHECK_MS = 50;

const VIBRATE_PULL_MS = 20;
const VIBRATE_LAND_MS = 12;
const VIBRATE_DONE_PATTERN = [15, 40, 25];

function readStoredMuted(): boolean | null {
  try {
    if (typeof localStorage !== "undefined") {
      const stored = localStorage.getItem(MUTED_STORAGE_KEY);
      return stored === null ? null : stored === "1";
    }
  } catch {
    // Storage blocked or throwing (private mode): use the value in memory.
  }
  return null;
}

function writeStoredMuted(muted: boolean): void {
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(MUTED_STORAGE_KEY, muted ? "1" : "0");
    }
  } catch {
    // Storage blocked or throwing: the in-memory value still applies.
  }
}

/** Plays a sound `at` seconds from now. Above 1, `speed` is higher and shorter. */
function playSound(
  audio: AudioContextLike,
  buffers: Map<SoundName, BufferLike>,
  name: SoundName,
  at = 0,
  speed = 1,
): void {
  let buffer = buffers.get(name);
  if (!buffer) {
    const samples = drawSound(name, audio.sampleRate);
    buffer = audio.createBuffer(1, samples.length, audio.sampleRate);
    buffer.getChannelData(0).set(samples);
    buffers.set(name, buffer);
  }
  const source = audio.createBufferSource();
  source.buffer = buffer;
  source.playbackRate.value = speed;
  const gain = audio.createGain();
  gain.gain.value = LEVEL[name];
  source.connect(gain);
  gain.connect(audio.destination);
  source.start(audio.currentTime + at);
}

/**
 * Sound and haptics for the spin screen. Safe to call anywhere: with no
 * AudioContext, no navigator.vibrate or no localStorage, each call is a no-op.
 * Nothing global is touched until a method is called.
 */
export function createFeedback(): Feedback {
  let muted = false;
  let context: AudioContextLike | null = null;
  /** Worked out on first use, then replayed. */
  const buffers = new Map<SoundName, BufferLike>();

  // Read every time: the sound switch lives in another component.
  const isMuted = (): boolean => readStoredMuted() ?? muted;

  /** Creates the AudioContext on first use (inside a user gesture) and resumes it if suspended. */
  const getContext = (): AudioContextLike | null => {
    if (context !== null) {
      // Also "interrupted", where iOS leaves it after a call or a switch of app.
      if (context.state !== "running") {
        context.resume().catch(() => {
          // Autoplay policy refused: stay silent.
        });
      }
      return context;
    }
    try {
      const globals = globalThis as unknown as AudioGlobals;
      const Constructor = globals.AudioContext ?? globals.webkitAudioContext;
      if (typeof Constructor !== "function") {
        return null;
      }
      context = new Constructor();
      if (context.state === "suspended") {
        context.resume().catch(() => {
          // Autoplay policy refused: stay silent.
        });
      }
      return context;
    } catch {
      return null;
    }
  };

  const sound = (play: (audio: AudioContextLike) => void): void => {
    if (isMuted()) {
      return;
    }
    try {
      const audio = getContext();
      if (audio !== null) {
        play(audio);
      }
    } catch {
      // A failing audio backend must never break the spin.
    }
  };

  /**
   * For sounds outside a tap: only when audio is already running. Otherwise a
   * phone that has not been touched yet would save them up and play them late.
   */
  const ifPlaying = (play: (audio: AudioContextLike) => void): void => {
    if (context?.state === "running") sound(play);
  };

  let rollTimer: ReturnType<typeof setInterval> | undefined;
  const stopRoll = (): void => {
    clearInterval(rollTimer);
    rollTimer = undefined;
  };

  const vibrate = (pattern: number | number[]): void => {
    if (isMuted()) {
      return;
    }
    try {
      if (
        typeof navigator !== "undefined" &&
        typeof navigator.vibrate === "function"
      ) {
        navigator.vibrate(pattern);
      }
    } catch {
      // Haptics unsupported or refused: ignore.
    }
  };

  return {
    pull: () => {
      vibrate(VIBRATE_PULL_MS);
      sound((audio) => playSound(audio, buffers, "pull"));
    },

    notch: () => {
      ifPlaying((audio) => playSound(audio, buffers, "notch"));
    },

    roll: (ticks) => {
      stopRoll();
      const began = Date.now();
      let n = 0;
      const topUp = () => {
        const elapsed = (Date.now() - began) / 1000;
        let tick = ticks(n);
        while (tick && tick.at < elapsed + TICK_AHEAD_S) {
          const { at, reel } = tick;
          // A phone that was asleep skips what it missed.
          if (at >= elapsed) {
            const speed =
              TICK_SPEEDS[reel] + TICK_WOBBLE[n % TICK_WOBBLE.length];
            ifPlaying((audio) =>
              playSound(audio, buffers, "tick", at - elapsed, speed),
            );
          }
          n += 1;
          tick = ticks(n);
        }
        if (!tick) stopRoll();
      };
      rollTimer = setInterval(topUp, TICK_CHECK_MS);
      topUp();
    },

    stopRoll,

    land: (reelIndex: number) => {
      const index = Number.isFinite(reelIndex)
        ? Math.min(Math.max(Math.trunc(reelIndex), 0), 2)
        : 0;
      vibrate(VIBRATE_LAND_MS);
      sound((audio) =>
        playSound(audio, buffers, "land", 0, LAND_SPEEDS[index]),
      );
    },

    done: () => {
      vibrate(VIBRATE_DONE_PATTERN);
      // Just after the last reel's clunk, so the two don't blur.
      sound((audio) => playSound(audio, buffers, "bell", 0.12));
    },

    isMuted,

    setMuted: (value: boolean) => {
      muted = value;
      writeStoredMuted(value);
    },
  };
}
