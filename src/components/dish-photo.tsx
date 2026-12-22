import type { Dish } from "@/components/use-dishes";

export function DishPhoto({ dish, name }: { dish: Dish; name: string }) {
  if (!dish.photo) {
    return (
      <div className="aspect-square w-full rounded-xl bg-zinc-200 dark:bg-zinc-800" />
    );
  }
  return (
    // A signed, short-lived URL: nothing for next/image to optimise.
    // biome-ignore lint/performance/noImgElement: see above
    <img
      alt={`Dish by ${name}`}
      className="aspect-square w-full rounded-xl object-cover"
      src={dish.photo}
    />
  );
}
