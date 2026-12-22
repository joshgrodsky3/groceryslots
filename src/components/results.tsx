import { DishPhoto } from "@/components/dish-photo";
import type { Dish } from "@/components/use-dishes";
import { winner } from "@/lib/kitchen/cookoff";

/** The last cook-off: who won, with both dishes. */
export function Results({
  dishes,
  me,
  partnerName,
}: {
  dishes: Dish[];
  me: string;
  partnerName: string;
}) {
  if (dishes.length < 2 || dishes.some((d) => d.total === null)) return null;
  const won = winner(dishes.map((d) => ({ cookId: d.cookId, total: d.total })));
  const name = (id: string) => (id === me ? "You" : partnerName);
  return (
    <div className="flex w-full max-w-xs flex-col items-center gap-2">
      <h2 className="text-xl font-semibold">
        {won ? `${name(won)} won! 🏆` : "It's a tie!"}
      </h2>
      <div className="grid w-full grid-cols-2 gap-2">
        {dishes.map((dish) => (
          <figure
            key={dish.id}
            className={`rounded-2xl border p-1 ${
              dish.cookId === won ? "border-amber-400" : "border-transparent"
            }`}
          >
            <DishPhoto dish={dish} name={name(dish.cookId)} />
            <figcaption className="mt-1 text-sm">
              {name(dish.cookId)}: <strong>{dish.total}</strong> / 30
            </figcaption>
          </figure>
        ))}
      </div>
    </div>
  );
}
