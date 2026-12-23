import type { Ingredient, ReelKey } from "@/lib/spin/types";

/** What one scrolling row shows. */
export type StripItem = Pick<Ingredient, "emoji" | "name">;

/**
 * Stand-ins for when there is no strip from the server: they loop while the first
 * spin is in flight, and sit beside the result of a round restored after a
 * refresh. All have drawn sprites.
 */
export const WAITING_FILLER: Record<ReelKey, readonly StripItem[]> = {
  produce: [
    { emoji: "🥒", name: "Zucchini" },
    { emoji: "🟣", name: "Beets" },
    { emoji: "🥬", name: "Cabbage" },
    { emoji: "🎃", name: "Butternut squash" },
    { emoji: "🌿", name: "Asparagus" },
    { emoji: "🥦", name: "Cauliflower" },
  ],
  protein: [
    { emoji: "🐟", name: "Salmon fillet" },
    { emoji: "🟨", name: "Firm tofu" },
    { emoji: "🥩", name: "Ground beef" },
    { emoji: "🐑", name: "Lamb chops" },
    { emoji: "🍤", name: "Shrimp" },
    { emoji: "🍗", name: "Chicken breast" },
  ],
  wildcard: [
    { emoji: "🟡", name: "Dijon mustard" },
    { emoji: "🥬", name: "Kimchi" },
    { emoji: "🍶", name: "Soy sauce" },
    { emoji: "🍫", name: "Nutella" },
    { emoji: "🌼", name: "Saffron" },
    { emoji: "🍜", name: "Instant ramen" },
  ],
};
