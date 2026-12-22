import { describe, expect, it } from "vitest";
import { MAX_NAME_LENGTH, parseInviteCode, parseName } from "./validate";

describe("parseName", () => {
  it("trims and collapses spaces", () => {
    expect(parseName("  Josh   G ")).toBe("Josh G");
  });

  it("rejects empty, too long and non-string values", () => {
    expect(parseName("   ")).toBeNull();
    expect(parseName("a".repeat(MAX_NAME_LENGTH + 1))).toBeNull();
    expect(parseName(null)).toBeNull();
  });
});

describe("parseInviteCode", () => {
  it("accepts a database code only", () => {
    expect(parseInviteCode("0a1b2c3d4e")).toBe("0a1b2c3d4e");
    expect(parseInviteCode("../kitchen")).toBeNull();
    expect(parseInviteCode("0a1b")).toBeNull();
  });
});
