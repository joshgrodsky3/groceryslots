import sprites from "@/lib/spin/sprites.json";
import type { Ingredient } from "@/lib/spin/types";

/** A drawn sprite where the emoji is missing or misleading, otherwise the emoji. */
export function IngredientIcon({
  ingredient,
  className,
}: {
  ingredient: Pick<Ingredient, "name" | "emoji">;
  /** Sizes both forms: a text size for emoji, a box size for sprites. */
  className: { emoji: string; sprite: string };
}) {
  const sprite = (sprites as Record<string, string>)[ingredient.name];
  return sprite ? (
    // biome-ignore lint/performance/noImgElement: small static SVGs, next/image adds nothing
    <img
      alt=""
      aria-hidden="true"
      className={`shrink-0 ${className.sprite}`}
      src={`/sprites/${sprite}.svg`}
    />
  ) : (
    <span aria-hidden="true" className={`leading-none ${className.emoji}`}>
      {ingredient.emoji ?? "🛒"}
    </span>
  );
}
