export const AVATARS = [
  "🍕",
  "🌮",
  "🍣",
  "🍔",
  "🍜",
  "🥑",
  "🌶️",
  "🍩",
  "🍓",
  "🥐",
  "🧀",
  "🍤",
] as const;

/** Shown for cooks who haven't picked one. */
export const NO_AVATAR = "🍽️";

/** Accepts only the offered emoji. The column is client-writable, so check on read too. */
export function parseAvatar(value: unknown): string | null {
  return (AVATARS as readonly unknown[]).includes(value)
    ? (value as string)
    : null;
}
