import { describe, it, expect } from "vitest";
import type { Community } from "@shared/communities";
import { activeTimeout, timeoutEndText } from "./timeout";

const now = Date.parse("2026-11-29T12:00:00Z");
const community = (timeoutUntil: string | null, permissions: string[] = ["sendMessages"]) =>
  ({
    members: [{ user_id: "me", role: "member", roleIds: [], joinedAt: "", timeoutUntil }],
    permissions,
  }) as unknown as Community;

describe("activeTimeout", () => {
  it("is the end of a timeout still running", () => {
    expect(activeTimeout(community("2026-11-29T12:05:00Z"), "me", now)?.toISOString()).toBe("2026-11-29T12:05:00.000Z");
  });

  it("is null when there is none, it has ended, or I'm an administrator", () => {
    expect(activeTimeout(community(null), "me", now)).toBeNull();
    expect(activeTimeout(community("2026-11-29T11:59:00Z"), "me", now)).toBeNull();
    expect(activeTimeout(community("2026-11-29T12:05:00Z", ["administrator"]), "me", now)).toBeNull();
    expect(activeTimeout(community("2026-11-29T12:05:00Z"), "someone else", now)).toBeNull();
  });
});

describe("timeoutEndText", () => {
  it("names the day only when it isn't today", () => {
    const today = new Date(2026, 10, 29, 9, 0);
    expect(timeoutEndText(new Date(2026, 10, 29, 15, 45), today)).not.toMatch(/Nov/);
    expect(timeoutEndText(new Date(2026, 11, 2, 15, 45), today)).toMatch(/Dec/);
  });
});
