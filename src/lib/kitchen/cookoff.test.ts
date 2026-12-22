import { describe, expect, it } from "vitest";
import { timeLeft, total, winner } from "@/lib/kitchen/cookoff";

describe("cook-off", () => {
  it("adds up the three ratings", () => {
    expect(total({ taste: 8, creativity: 6, ingredient_use: 9 })).toBe(23);
  });

  it("picks the higher total, or nobody", () => {
    const a = { cookId: "a", total: 20 };
    expect(winner([a, { cookId: "b", total: 25 }])).toBe("b");
    expect(winner([a, { cookId: "b", total: 20 }])).toBeNull();
    expect(winner([a, { cookId: "b", total: null }])).toBeNull();
    expect(winner([a])).toBeNull();
  });

  it("counts down and then stops", () => {
    const start = "2026-12-22T12:00:00.000Z";
    const at = (s: string) => Date.parse(`2026-12-22T${s}Z`);
    expect(timeLeft(start, 30, at("12:00:00"))).toBe("30:00");
    expect(timeLeft(start, 30, at("12:29:55"))).toBe("0:05");
    expect(timeLeft(start, 30, at("12:30:00"))).toBeNull();
  });
});
