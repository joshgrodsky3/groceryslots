import { REEL_KEYS, REEL_LABELS } from "@/lib/spin/types";

/** A move one cook tells the other about, over Supabase Realtime. */
export type Move =
  | { type: "pull" }
  | { type: "respin" }
  | { type: "keep" }
  | { type: "vote" }
  | { type: "lock"; index: number; locked: boolean }
  | { type: "new_round" };

/** Anyone holding the channel name can send, so check what arrives. */
export function parseMove(value: unknown): Move | null {
  if (typeof value !== "object" || value === null) return null;
  const { type, index, locked } = value as Record<string, unknown>;
  if (
    type === "pull" ||
    type === "respin" ||
    type === "keep" ||
    type === "vote" ||
    type === "new_round"
  ) {
    return { type };
  }
  if (
    type === "lock" &&
    (index === 0 || index === 1 || index === 2) &&
    typeof locked === "boolean"
  ) {
    return { type, index, locked };
  }
  return null;
}

export function describeMove(who: string, move: Move): string {
  switch (move.type) {
    case "pull":
      return `${who} pulled the lever`;
    case "respin":
      return "Both voted to re-roll";
    case "keep":
      return "Keeping this spin";
    case "vote":
      return `${who} voted`;
    case "new_round":
      return `${who} cleared the reels for a new round`;
    case "lock": {
      const reel = REEL_LABELS[REEL_KEYS[move.index] ?? "produce"];
      return `${who} ${move.locked ? "locked" : "unlocked"} ${reel}`;
    }
  }
}
