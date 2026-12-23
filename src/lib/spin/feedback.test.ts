import { afterEach, describe, expect, it, vi } from "vitest";
import { createFeedback, MUTED_STORAGE_KEY } from "@/lib/spin/feedback";

type FakeSource = {
  buffer: { length: number } | null;
  playbackRate: { value: number };
  connect: (node: unknown) => void;
  start: (when: number) => void;
};

type FakeAudioContext = {
  state: string;
  resume: ReturnType<typeof vi.fn>;
  /** Every sound played, in order. */
  sources: FakeSource[];
};

/** Builds a fake AudioContext class that records every sound it plays. */
function makeFakeAudioContextClass(initialState = "running") {
  const instances: FakeAudioContext[] = [];

  class FakeAudioContextImpl {
    state = initialState;
    currentTime = 0;
    sampleRate = 8000;
    destination = {};
    resume = vi.fn(() => Promise.resolve());
    sources: FakeSource[] = [];

    constructor() {
      instances.push(this);
    }

    createBuffer(_channels: number, length: number) {
      const samples = new Float32Array(length);
      return { length, getChannelData: () => samples };
    }

    createBufferSource(): FakeSource {
      const source: FakeSource = {
        buffer: null,
        playbackRate: { value: 1 },
        connect: () => {},
        start: () => {},
      };
      this.sources.push(source);
      return source;
    }

    createGain() {
      return { gain: { value: 1 }, connect: () => {} };
    }
  }

  return { Constructor: FakeAudioContextImpl, instances };
}

/** In-memory localStorage stand-in. */
function makeStorage() {
  const map = new Map<string, string>();
  return {
    map,
    getItem: vi.fn((key: string) => map.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => {
      map.set(key, value);
    }),
    removeItem: vi.fn((key: string) => {
      map.delete(key);
    }),
  };
}

/** How fast the nth sound was played: lower is deeper. */
function speed(context: FakeAudioContext, nth: number): number {
  const source = context.sources[nth];
  if (source === undefined) {
    throw new Error(`No sound ${nth}`);
  }
  return source.playbackRate.value;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("createFeedback without browser globals", () => {
  it("does not throw on creation or any call", () => {
    expect(() => {
      const feedback = createFeedback();
      feedback.pull();
      feedback.land(0);
      feedback.land(2);
      feedback.done();
      feedback.setMuted(true);
      feedback.setMuted(false);
      feedback.isMuted();
    }).not.toThrow();
  });

  it("reports unmuted when nothing is stored", () => {
    expect(createFeedback().isMuted()).toBe(false);
  });
});

describe("vibration", () => {
  it("uses the documented patterns for pull, land and done", () => {
    const vibrate = vi.fn(() => true);
    vi.stubGlobal("navigator", { vibrate });
    const feedback = createFeedback();

    feedback.pull();
    feedback.land(1);
    feedback.done();

    expect(vibrate).toHaveBeenNthCalledWith(1, 20);
    expect(vibrate).toHaveBeenNthCalledWith(2, 12);
    expect(vibrate).toHaveBeenNthCalledWith(3, [15, 40, 25]);
  });

  it("does nothing when navigator.vibrate is missing", () => {
    vi.stubGlobal("navigator", {});
    expect(() => createFeedback().pull()).not.toThrow();
  });

  it("swallows a vibrate call that throws", () => {
    vi.stubGlobal("navigator", {
      vibrate: () => {
        throw new Error("refused");
      },
    });
    expect(() => createFeedback().land(0)).not.toThrow();
  });
});

describe("mute", () => {
  it("persists to localStorage and is read back by a new instance", () => {
    const storage = makeStorage();
    vi.stubGlobal("localStorage", storage);

    createFeedback().setMuted(true);
    expect(storage.map.get(MUTED_STORAGE_KEY)).toBe("1");
    expect(createFeedback().isMuted()).toBe(true);

    createFeedback().setMuted(false);
    expect(storage.map.get(MUTED_STORAGE_KEY)).toBe("0");
    expect(createFeedback().isMuted()).toBe(false);
  });

  it("blocks vibrate and sound while muted", () => {
    const vibrate = vi.fn(() => true);
    vi.stubGlobal("navigator", { vibrate });
    vi.stubGlobal("localStorage", makeStorage());
    const { Constructor, instances } = makeFakeAudioContextClass();
    vi.stubGlobal("AudioContext", Constructor);

    const feedback = createFeedback();
    feedback.setMuted(true);
    feedback.pull();
    feedback.land(0);
    feedback.done();

    expect(vibrate).not.toHaveBeenCalled();
    expect(instances).toHaveLength(0);
  });

  it("reads the stored flag on first use, so a muted user stays silent after reload", () => {
    const storage = makeStorage();
    storage.map.set(MUTED_STORAGE_KEY, "1");
    vi.stubGlobal("localStorage", storage);
    const vibrate = vi.fn(() => true);
    vi.stubGlobal("navigator", { vibrate });

    createFeedback().pull();

    expect(vibrate).not.toHaveBeenCalled();
  });

  it("stays usable when localStorage throws", () => {
    vi.stubGlobal("localStorage", {
      getItem: () => {
        throw new Error("denied");
      },
      setItem: () => {
        throw new Error("denied");
      },
    });
    const feedback = createFeedback();

    expect(feedback.isMuted()).toBe(false);
    expect(() => {
      feedback.setMuted(true);
      feedback.pull();
    }).not.toThrow();
    expect(feedback.isMuted()).toBe(true);
  });
});

describe("sound", () => {
  it("creates the AudioContext lazily, on the first sound", () => {
    const { Constructor, instances } = makeFakeAudioContextClass();
    vi.stubGlobal("AudioContext", Constructor);
    const feedback = createFeedback();

    expect(instances).toHaveLength(0);
    feedback.pull();
    expect(instances).toHaveLength(1);
  });

  it("lands each reel deeper than the last", () => {
    const { Constructor, instances } = makeFakeAudioContextClass();
    vi.stubGlobal("AudioContext", Constructor);
    const feedback = createFeedback();

    feedback.land(0);
    feedback.land(1);
    feedback.land(2);

    const [context] = instances;
    if (context === undefined) {
      throw new Error("expected an AudioContext");
    }
    expect(speed(context, 1)).toBeLessThan(speed(context, 0));
    expect(speed(context, 2)).toBeLessThan(speed(context, 1));
  });

  it("clamps an out-of-range land index instead of failing", () => {
    const { Constructor, instances } = makeFakeAudioContextClass();
    vi.stubGlobal("AudioContext", Constructor);
    const feedback = createFeedback();

    expect(() => {
      feedback.land(9);
      feedback.land(-4);
      feedback.land(Number.NaN);
      feedback.land(2);
      feedback.land(0);
    }).not.toThrow();

    const [context] = instances;
    if (context === undefined) {
      throw new Error("expected an AudioContext");
    }
    // land(9) clamps to index 2, land(-4) and land(NaN) clamp to index 0.
    expect(speed(context, 0)).toBe(speed(context, 3));
    expect(speed(context, 1)).toBe(speed(context, 4));
    expect(speed(context, 2)).toBe(speed(context, 4));
  });

  it("resumes a suspended context", () => {
    const { Constructor, instances } = makeFakeAudioContextClass("suspended");
    vi.stubGlobal("AudioContext", Constructor);

    createFeedback().pull();

    const [context] = instances;
    expect(context?.resume).toHaveBeenCalled();
  });

  it("falls back to webkitAudioContext", () => {
    const { Constructor, instances } = makeFakeAudioContextClass();
    vi.stubGlobal("webkitAudioContext", Constructor);

    createFeedback().done();

    expect(instances).toHaveLength(1);
  });

  it("stays silent when the AudioContext constructor throws", () => {
    vi.stubGlobal(
      "AudioContext",
      class {
        constructor() {
          throw new Error("no audio");
        }
      },
    );
    const feedback = createFeedback();

    expect(() => {
      feedback.pull();
      feedback.done();
    }).not.toThrow();
  });
});

describe("rolling", () => {
  /** Ten ticks, a tenth of a second apart. */
  const ticks = (n: number) =>
    n < 10 ? { at: n / 10, reel: n % 3 } : undefined;

  afterEach(() => {
    vi.useRealTimers();
  });

  it("stays silent until a tap has started the audio", () => {
    vi.useFakeTimers();
    const { Constructor, instances } = makeFakeAudioContextClass();
    vi.stubGlobal("AudioContext", Constructor);
    const feedback = createFeedback();
    feedback.notch();
    feedback.roll(ticks);
    vi.advanceTimersByTime(2000);
    expect(instances).toHaveLength(0);
  });

  it("plays each tick once, then stops by itself", () => {
    vi.useFakeTimers();
    const { Constructor, instances } = makeFakeAudioContextClass();
    vi.stubGlobal("AudioContext", Constructor);
    const feedback = createFeedback();
    feedback.pull();
    const before = instances[0].sources.length;
    feedback.roll(ticks);
    vi.advanceTimersByTime(5000);
    expect(instances[0].sources.length - before).toBe(10);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("stops at once when told to, and when muted", () => {
    vi.useFakeTimers();
    const { Constructor, instances } = makeFakeAudioContextClass();
    vi.stubGlobal("AudioContext", Constructor);
    vi.stubGlobal("localStorage", makeStorage());
    const feedback = createFeedback();
    feedback.pull();
    feedback.roll(ticks);
    vi.advanceTimersByTime(300);
    feedback.stopRoll();
    const stopped = instances[0].sources.length;
    vi.advanceTimersByTime(2000);
    expect(instances[0].sources.length).toBe(stopped);

    feedback.setMuted(true);
    feedback.roll(ticks);
    vi.advanceTimersByTime(2000);
    expect(instances[0].sources.length).toBe(stopped);
  });

  it("wakes audio that iOS interrupted", () => {
    const { Constructor, instances } = makeFakeAudioContextClass("interrupted");
    vi.stubGlobal("AudioContext", Constructor);
    const feedback = createFeedback();
    feedback.pull();
    feedback.pull();
    expect(instances[0].resume).toHaveBeenCalled();
  });
});
