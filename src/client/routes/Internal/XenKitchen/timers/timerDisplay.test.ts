import { describe, expect, it } from "vitest";
import type { KitchenTimer } from "@shared/xenkitchen/timers";
import { barTimer, sortTimers } from "./timerDisplay";

const NOW = 1_000_000;
const timer = (id: string, over: Partial<KitchenTimer>): KitchenTimer => ({
  id,
  label: id,
  durationSeconds: 60,
  endAt: NOW + 60_000,
  halfwayAt: null,
  halfwayRemainingMs: null,
  pausedMs: null,
  version: 0,
  ...over,
});

describe("barTimer", () => {
  const soon = timer("soon", { endAt: NOW + 5_000 });
  const later = timer("later", { endAt: NOW + 50_000 });
  const paused = timer("paused", { endAt: null, pausedMs: 1_000 });
  const done = timer("done", { endAt: NOW - 1 });
  const pick = (...timers: KitchenTimer[]) => barTimer(sortTimers(timers, NOW), NOW)?.id;

  it("shows one that is done first, then the next to finish, then a paused one", () => {
    expect(pick(later, soon, paused, done)).toBe("done");
    expect(pick(later, paused, soon)).toBe("soon");
    expect(pick(paused)).toBe("paused");
    expect(pick()).toBeUndefined();
  });
});
