import { describe, it, expect } from "vitest";
import { stillMuted } from "./mute";

describe("stillMuted", () => {
  const now = Date.parse("2026-01-01T12:00:00Z");
  it("holds a mute with no end, and a timed one until its end", () => {
    expect(stillMuted(true, null, now)).toBe(true);
    expect(stillMuted(true, "2026-01-01T12:15:00Z", now)).toBe(true);
    expect(stillMuted(true, "2026-01-01T11:45:00Z", now)).toBe(false);
    expect(stillMuted(false, null, now)).toBe(false);
  });
});
