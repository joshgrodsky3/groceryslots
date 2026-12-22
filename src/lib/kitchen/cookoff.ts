/** The cook-off after a kept spin: timer, dish photos and scoring. */

export const TIMER_CHOICES = [30, 45, 60] as const;

/** What each cook rates on the other's dish, 1 to 10. Columns of public.votes. */
export const CRITERIA = [
  { key: "taste", label: "Taste" },
  { key: "creativity", label: "Creativity" },
  { key: "ingredient_use", label: "Use of ingredients" },
] as const;

export type Scores = Record<(typeof CRITERIA)[number]["key"], number>;

export const total = (scores: Scores): number =>
  CRITERIA.reduce((sum, c) => sum + scores[c.key], 0);

/** The cook with the higher total; null for a tie or a missing score. */
export function winner(
  totals: { cookId: string; total: number | null }[],
): string | null {
  const [a, b] = totals;
  if (!a || !b || a.total === null || b.total === null) return null;
  if (a.total === b.total) return null;
  return a.total > b.total ? a.cookId : b.cookId;
}

/** "12:05" until the deadline, or null once it has passed. */
export function timeLeft(
  startedAt: string,
  minutes: number,
  now: number,
): string | null {
  const left = Math.ceil(
    (Date.parse(startedAt) + minutes * 60_000 - now) / 1000,
  );
  if (left <= 0) return null;
  return `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
}
