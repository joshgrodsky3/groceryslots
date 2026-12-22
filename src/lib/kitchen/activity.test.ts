import { describe, expect, it } from "vitest";
import { describeMove, parseMove } from "./activity";

describe("kitchen activity", () => {
  it("names the cook and the reel", () => {
    expect(
      describeMove("Sofiya", { type: "lock", index: 1, locked: true }),
    ).toBe("Sofiya locked Protein");
  });

  it("ignores malformed messages", () => {
    expect(parseMove({ type: "lock", index: 7, locked: true })).toBeNull();
    expect(parseMove({ type: "<b>" })).toBeNull();
    expect(parseMove(null)).toBeNull();
  });
});
