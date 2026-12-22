"use client";

import { IngredientIcon } from "@/components/ingredient-icon";
import type { Ingredient } from "@/lib/spin/types";

const DIFFICULTY_MAX = 5;

export function IngredientCard({
  ingredient,
  nameTestId,
}: {
  ingredient: Ingredient;
  /** Optional data-testid for the name element (the reel passes its reelName id). */
  nameTestId?: string;
}) {
  const difficulty = Math.min(
    DIFFICULTY_MAX,
    Math.max(0, Math.round(ingredient.difficulty)),
  );

  return (
    <div className="flex h-full w-full items-center gap-2">
      <IngredientIcon
        className={{ emoji: "text-6xl w-20 text-center", sprite: "size-20" }}
        ingredient={ingredient}
      />
      <div className="min-w-0 flex-1 text-left">
        <p
          data-testid={nameTestId}
          className="text-balance break-words text-xl font-bold leading-6"
        >
          {ingredient.name}
        </p>
        <p className="mt-1 text-sm text-slate">
          Difficulty {difficulty} of {DIFFICULTY_MAX}
        </p>
      </div>
    </div>
  );
}
