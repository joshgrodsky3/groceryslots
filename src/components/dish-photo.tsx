import type { Dish } from "@/components/use-dishes";

/** A dish on its plate; the winner's rim is butter. */
export function DishPhoto({
  dish,
  name,
  won = false,
}: {
  dish: Dish;
  name: string;
  won?: boolean;
}) {
  const rim = `aspect-square w-full rounded-full border-8 bg-enamel ${won ? "border-butter" : "border-navy"}`;
  if (!dish.photo) return <div className={rim} />;
  return (
    // A signed, short-lived URL: nothing for next/image to optimise.
    // biome-ignore lint/performance/noImgElement: see above
    <img
      alt={`Dish by ${name}`}
      className={`${rim} object-cover`}
      src={dish.photo}
    />
  );
}
