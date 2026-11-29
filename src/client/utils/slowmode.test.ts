import { describe, it, expect } from "vitest";
import { slowmodeWait } from "./slowmode";
import type { LocalMessage } from "./chatCache";

const now = Date.parse("2026-01-01T12:00:00Z");
const message = (from: string, secondsAgo: number) =>
  ({ from, kind: "text", createdAt: new Date(now - secondsAgo * 1000).toISOString() }) as LocalMessage;

describe("slowmodeWait", () => {
  it("counts down from my own latest message only", () => {
    expect(slowmodeWait(30, [message("me", 100), message("me", 10), message("you", 1)], "me", now)).toBe(20);
    expect(slowmodeWait(30, [message("you", 1)], "me", now)).toBe(0);
    expect(slowmodeWait(30, [message("me", 45)], "me", now)).toBe(0);
  });
  it("is nothing with slowmode off, and never more than the wait itself", () => {
    expect(slowmodeWait(0, [message("me", 1)], "me", now)).toBe(0);
    expect(slowmodeWait(30, [message("me", -600)], "me", now)).toBe(30);
  });
});
