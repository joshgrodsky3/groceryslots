import { useSyncExternalStore } from "react";

/** localStorage key: "1" while a cook in a kitchen would rather roll alone. */
export const SOLO_STORAGE_KEY = "grocery-slots:solo";

const listeners = new Set<() => void>();
/** Still switches for this visit when storage is blocked. */
let fallback = false;

export function isSolo(): boolean {
  try {
    if (typeof localStorage === "undefined") return false;
    return localStorage.getItem(SOLO_STORAGE_KEY) === "1";
  } catch {
    return fallback;
  }
}

/** The kitchen, its partner and its round stay as they are; only this phone steps out. */
export function setSolo(solo: boolean): void {
  fallback = solo;
  try {
    if (solo) localStorage.setItem(SOLO_STORAGE_KEY, "1");
    else localStorage.removeItem(SOLO_STORAGE_KEY);
  } catch {
    // Storage blocked: the fallback above applies.
  }
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useSolo(): boolean {
  return useSyncExternalStore(subscribe, isSolo, () => false);
}
