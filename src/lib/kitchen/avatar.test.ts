import { describe, expect, it } from "vitest";
import { AVATARS, parseAvatar } from "./avatar";

describe("parseAvatar", () => {
  it("accepts offered emoji only", () => {
    expect(parseAvatar(AVATARS[0])).toBe(AVATARS[0]);
    expect(parseAvatar("https://example.com/a.png")).toBeNull();
    expect(parseAvatar(null)).toBeNull();
  });
});
