/** A kitchen's shared round: the columns of public.rounds the app uses. */
export type Round = {
  id: string;
  ingredient_ids: [number, number, number];
  locked_reels: [boolean, boolean, boolean];
  respins_left: number;
  status: string;
};

export const ROUND_COLUMNS =
  "id, ingredient_ids, locked_reels, respins_left, status";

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
