import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import sprites from "./sprites.json";

describe("sprites", () => {
  it("has a file for every mapped ingredient", () => {
    const missing = Object.values(sprites).filter(
      (id) => !existsSync(`public/sprites/${id}.svg`),
    );
    expect(missing).toEqual([]);
  });
});
