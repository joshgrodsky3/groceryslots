"use client";

import { IngredientIcon } from "@/components/ingredient-icon";
import type { Ingredient } from "@/lib/spin/types";

/** One ingredient in a column of the slot window. */
export function IngredientCard({
  ingredient,
  nameTestId,
}: {
  ingredient: Ingredient;
  /** Optional data-testid for the name element (the reel passes its reelName id). */
  nameTestId?: string;
}) {
  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-3 px-1 text-center">
      <IngredientIcon
        className={{
          emoji: "flex size-24 shrink-0 items-center justify-center text-7xl",
          sprite: "size-24",
        }}
        ingredient={ingredient}
      />
      <p
        data-testid={nameTestId}
        className="line-clamp-2 h-11 w-full hyphens-auto break-words text-base font-bold leading-[22px]"
      >
        {ingredient.name}
      </p>
    </div>
  );
}
