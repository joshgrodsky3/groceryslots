import type { Ingredient, ReelKey } from "@/lib/spin/types";

/** What one scrolling row shows. */
export type StripItem = Pick<Ingredient, "emoji" | "name">;

/**
 * Generic groceries that loop while the server call is in flight and there is no
 * earlier strip to reuse (first pull, or a round restored after a refresh).
 */
export const WAITING_FILLER: Record<ReelKey, readonly StripItem[]> = {
  produce: [
    { emoji: "🥕", name: "Carrot" },
    { emoji: "🥦", name: "Broccoli" },
    { emoji: "🍅", name: "Tomato" },
    { emoji: "🧅", name: "Onion" },
    { emoji: "🌽", name: "Sweetcorn" },
    { emoji: "🍋", name: "Lemon" },
  ],
  protein: [
    { emoji: "🥚", name: "Eggs" },
    { emoji: "🍗", name: "Chicken" },
    { emoji: "🐟", name: "Fish" },
    { emoji: "🥩", name: "Beef" },
    { emoji: "🍤", name: "Prawns" },
    { emoji: "🫘", name: "Beans" },
  ],
  wildcard: [
    { emoji: "🍚", name: "Rice" },
    { emoji: "🍝", name: "Pasta" },
    { emoji: "🧀", name: "Cheese" },
    { emoji: "🥜", name: "Peanuts" },
    { emoji: "🍯", name: "Honey" },
    { emoji: "🥫", name: "Tinned soup" },
  ],
};
