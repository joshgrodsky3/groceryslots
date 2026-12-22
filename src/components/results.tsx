"use client";

import { useState } from "react";
import { DishPhoto } from "@/components/dish-photo";
import type { Dish } from "@/components/use-dishes";
import { CRITERIA, winner } from "@/lib/kitchen/cookoff";
import { TEXT_LINK } from "@/lib/ui";

export const resultsReady = (dishes: Dish[]): boolean =>
  dishes.length >= 2 && dishes.every((d) => d.total !== null);

/** The last cook-off: who won, both dishes and how each was scored. */
export function Results({
  dishes,
  me,
  partnerName,
}: {
  dishes: Dish[];
  me: string;
  partnerName: string;
}) {
  const [open, setOpen] = useState(false);
  if (!resultsReady(dishes)) return null;
  const won = winner(dishes.map((d) => ({ cookId: d.cookId, total: d.total })));
  const name = (id: string) => (id === me ? "You" : partnerName);
  // Winner first.
  const ordered = [...dishes].sort((a, b) => (b.total ?? 0) - (a.total ?? 0));
  return (
    <div className="flex w-full flex-col items-center gap-4">
      <h2 className="text-4xl font-bold text-butter">
        {won ? `${name(won)} won!` : "It's a tie!"}
      </h2>
      <div className="grid w-full grid-cols-2 divide-x divide-navy/15 rounded-3xl bg-enamel text-navy">
        {ordered.map((dish) => (
          <figure
            key={dish.id}
            className="flex flex-col items-center gap-3 px-3 py-6"
          >
            <DishPhoto
              dish={dish}
              name={name(dish.cookId)}
              won={dish.cookId === won}
            />
            <figcaption className="flex flex-col items-center gap-2">
              <span className="text-lg font-bold">{name(dish.cookId)}</span>
              <strong className="text-6xl font-bold leading-none">
                {dish.total}
              </strong>
            </figcaption>
          </figure>
        ))}
      </div>
      <button
        type="button"
        aria-expanded={open}
        className={TEXT_LINK}
        onClick={() => setOpen(!open)}
      >
        {open ? "Hide scores" : "Show scores"}
      </button>
      {open ? (
        <table className="w-full overflow-hidden rounded-3xl bg-enamel text-navy">
          <thead>
            <tr className="text-sm text-slate">
              <td />
              {ordered.map((dish) => (
                <th key={dish.id} scope="col" className="w-20 pt-3 pb-1">
                  {name(dish.cookId)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {CRITERIA.map((c) => (
              <tr key={c.key} className="border-t border-navy/15">
                <th scope="row" className="px-4 py-3 text-left font-medium">
                  {c.label}
                </th>
                {ordered.map((dish) => (
                  <td key={dish.id} className="text-center text-xl font-bold">
                    {dish.scores?.[c.key]}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
    </div>
  );
}
