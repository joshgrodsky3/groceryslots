import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import sprites from "./sprites.json";

/** The seed file is the ingredient list; the live table is loaded from it. */
const ROW =
  /^\s*\('((?:[^']|'')+)', '(\w+)', '[^']+', (\d), '[^']+', '(cheap|mid|splurge)'\)/gm;
const INGREDIENTS = [
  ...readFileSync("supabase/seed.sql", "utf8").matchAll(ROW),
].map(([, name, category, difficulty]) => ({
  name: name.replaceAll("''", "'"),
  category,
  difficulty: Number(difficulty),
}));
const CATEGORIES = ["produce", "protein", "pantry", "wildcard"];

describe("ingredient list", () => {
  it("has no repeated names", () => {
    const names = INGREDIENTS.map((i) => i.name.toLowerCase());
    expect(new Set(names).size).toBe(names.length);
  });

  it("has a drawing for every ingredient", () => {
    const missing = INGREDIENTS.filter((i) => !(i.name in sprites));
    expect(missing.map((i) => i.name)).toEqual([]);
  });

  it.each(
    CATEGORIES,
  )("gives %s the same size and difficulty mix", (category) => {
    const levels = [0, 0, 0, 0, 0];
    for (const i of INGREDIENTS) {
      if (i.category === category) levels[i.difficulty - 1] += 1;
    }
    expect(levels).toEqual([15, 17, 14, 9, 5]);
  });
});
