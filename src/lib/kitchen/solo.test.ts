import { afterEach, describe, expect, it, vi } from "vitest";
import { isSolo, SOLO_STORAGE_KEY, setSolo } from "@/lib/kitchen/solo";

function stubStorage() {
  const data = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => data.set(key, value),
    removeItem: (key: string) => data.delete(key),
  });
  return data;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("solo mode", () => {
  it("is off by default, and without storage", () => {
    expect(isSolo()).toBe(false);
    stubStorage();
    expect(isSolo()).toBe(false);
  });

  it("is remembered until switched off", () => {
    const data = stubStorage();
    setSolo(true);
    expect(data.get(SOLO_STORAGE_KEY)).toBe("1");
    expect(isSolo()).toBe(true);
    setSolo(false);
    expect(isSolo()).toBe(false);
  });

  it("still switches when storage is blocked", () => {
    const blocked = () => {
      throw new Error("blocked");
    };
    vi.stubGlobal("localStorage", {
      getItem: blocked,
      setItem: blocked,
      removeItem: blocked,
    });
    setSolo(true);
    expect(isSolo()).toBe(true);
    setSolo(false);
    expect(isSolo()).toBe(false);
  });
});
