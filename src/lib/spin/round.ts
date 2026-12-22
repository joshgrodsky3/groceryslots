/** A kitchen's shared round: the columns of public.rounds the app uses. */
export type Round = {
  id: string;
  ingredient_ids: [number, number, number];
  locked_reels: [boolean, boolean, boolean];
  /** Per reel: who locked it, and the re-rolls left at the time. */
  locked_by: (string | null)[];
  locked_at: (number | null)[];
  respins_left: number;
  status: string;
  /** When the cooking timer began. */
  started_at: string | null;
  timer_minutes: number;
  /** This roll's votes, by user id. */
  votes: Record<string, Vote>;
};

export type Vote = "keep" | "reroll";

export const ROUND_COLUMNS =
  "id, ingredient_ids, locked_reels, locked_by, locked_at, respins_left, status, votes, started_at, timer_minutes";

export type RoundResponse =
  | { ok: true; round: Round | null }
  | { ok: false; error: string };

/** A finished round means the table is clear. */
export function activeRound(round: Round | null): Round | null {
  return round && round.status !== "done" ? round : null;
}

/** Changes on every pull and re-spin, but not on a lock. */
export function spinKey(round: Round): string {
  return `${round.id}:${round.respins_left}`;
}

/** A vote is open after the first two rolls, until the kitchen keeps one. */
export function isVoting(round: Round): boolean {
  return round.status === "spinning" && round.respins_left > 0;
}

/**
 * Whether this cook may toggle the lock on a reel. Each cook gets one lock per
 * round: it can move until the next roll, and not after they have voted.
 */
export function canToggleLock(round: Round, me: string, reel: number): boolean {
  if (!isVoting(round) || round.votes[me]) return false;
  const holder = round.locked_by[reel];
  if (holder) {
    return holder === me && round.locked_at[reel] === round.respins_left;
  }
  return !round.locked_by.some(
    (by, i) => by === me && round.locked_at[i] !== round.respins_left,
  );
}

/** A cleared round that was actually settled on, not scrapped mid-vote. */
export function wasKept(round: Round, cooks: number): boolean {
  if (round.status !== "done") return false;
  const votes = Object.values(round.votes);
  return (
    round.respins_left === 0 ||
    (votes.length >= cooks && votes.includes("keep"))
  );
}
