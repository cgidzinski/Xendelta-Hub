import { describe, it, expect } from "vitest";
import {
  COST_CENTERS,
  billedRate,
  billingMonth,
  ceilGems,
  communitiesBilled,
  costOf,
  daysInBillingMonth,
  everythingFree,
  formatGems,
  monthProgress,
  previousBillingMonth,
  PERSON_FREE_TIER_GEMS,
  COMMUNITY_FREE_TIER_GEMS,
  BILLING_MARGIN,
  statementOf,
  type CostCenter,
} from "./billing";

const metered = (over: Partial<CostCenter> = {}): CostCenter => ({
  id: "calls",
  label: "Downloads",
  description: "",
  unit: "byte",
  displayUnit: "GB",
  unitsPerDisplayUnit: 1_000_000_000,
  costRate: 10,
  payer: "account",
  status: "metered",
  provider: "cloud_storage",
  ...over,
});

describe("the registry", () => {
  it("meters every center now: the three people pay for, and the three the house pays", () => {
    expect(COST_CENTERS.every((c) => c.status === "metered")).toBe(true);
    expect(COST_CENTERS.filter((c) => c.payer === "account").map((c) => c.id)).toEqual([
      "storage",
      "calls",
      "recipe_scans",
      "receipt_scans",
    ]);
    expect(everythingFree()).toBe(false);
    expect(communitiesBilled()).toBe(true);
    // 15 gems per GB-month at cost ($0.015), 35 billed.
    expect(billedRate(COST_CENTERS.find((c) => c.id === "storage")!)).toBe(35);
    expect(billedRate(COST_CENTERS.find((c) => c.id === "calls")!)).toBe(62.5); // $0.05 per GB
    expect(billedRate(COST_CENTERS.find((c) => c.id === "recipe_scans")!)).toBe(5);
    expect(billedRate(COST_CENTERS.find((c) => c.id === "receipt_scans")!)).toBe(5);
    for (const c of COST_CENTERS.filter((c) => c.payer === "house")) expect(billedRate(c)).toBe(0);
    expect(COST_CENTERS.some((c) => (c.id as string) === "downloads")).toBe(false);
  });

  it("has unique ids and positive unit sizes", () => {
    expect(new Set(COST_CENTERS.map((c) => c.id)).size).toBe(COST_CENTERS.length);
    for (const c of COST_CENTERS) expect(c.unitsPerDisplayUnit).toBeGreaterThan(0);
  });

  it("never bills the house's centers", () => {
    expect(billedRate(metered({ payer: "house" }))).toBe(0);
  });
});

describe("rates", () => {
  it("adds the margin to the cost rate", () => {
    expect(billedRate(metered(), 1.25)).toBe(12.5);
    expect(costOf(metered(), 500_000_000, 1.25)).toBe(6.25);
  });

  it("uses a center's own price instead of the margin, but never bills a free or house center", () => {
    expect(billedRate(metered({ price: 25 }), 1.25)).toBe(25);
    expect(billedRate(metered({ price: 25, status: "free" }))).toBe(0);
    expect(billedRate(metered({ price: 25, payer: "house" }))).toBe(0);
  });

  it("knows when something is being charged", () => {
    expect(everythingFree([metered()])).toBe(false);
    expect(communitiesBilled([metered()])).toBe(true);
  });
});

describe("statementOf", () => {
  it("is empty and owes nothing with no usage", () => {
    const s = statementOf([], 300);
    expect(s).toMatchObject({ lines: [], usageGems: 0, freeTierLeft: 300, amountDue: 0 });
  });

  it("leaves house centers off a bill", () => {
    const s = statementOf([{ center: "email", units: 5_000 }], 300);
    expect(s.lines).toHaveLength(0); // house centers never appear on a bill
    expect(s.amountDue).toBe(0);
  });

  it("prices storage by GB-month: 5 GB for 30 days is 175 gems", () => {
    const s = statementOf([{ center: "storage", units: 5_000_000_000 * 30 }], 300);
    expect(s.lines[0]).toMatchObject({ center: "storage", gems: 175, rate: 35 });
    expect(s.amountDue).toBe(0); // inside the free tier
  });

  it("keeps 50 GB free for a person and 200 GB for a community, however long the month is", () => {
    const GB = 1_000_000_000;
    for (const month of ["2027-01", "2027-02", "2028-02", "2027-04"]) {
      const days = daysInBillingMonth(month);
      const due = (gb: number, free: number) =>
        statementOf([{ center: "storage", units: gb * GB * days }], free, BILLING_MARGIN, days).amountDue;
      expect(due(50, PERSON_FREE_TIER_GEMS), month).toBe(0);
      expect(due(51, PERSON_FREE_TIER_GEMS), month).toBe(35);
      expect(due(200, COMMUNITY_FREE_TIER_GEMS), month).toBe(0);
      expect(due(201, COMMUNITY_FREE_TIER_GEMS), month).toBe(35);
    }
  });

  it("does not stretch what isn't stored by the day", () => {
    expect(statementOf([{ center: "recipe_scans", units: 3 }], 0, BILLING_MARGIN, 31).amountDue).toBe(15);
  });

  it("skips unknown and house centers", () => {
    const s = statementOf(
      [
        { center: "nope", units: 1 },
        { center: "email", units: 10 },
      ],
      0,
    );
    expect(s.lines).toEqual([]);
  });

  it("adds repeated usage of one center together", () => {
    const s = statementOf(
      [
        { center: "storage", units: 1 },
        { center: "storage", units: 2 },
      ],
      0,
    );
    expect(s.lines[0].units).toBe(3);
  });
});

describe("rounding", () => {
  it("rounds what is paid up to a whole gem, once, and ignores float noise", () => {
    expect(ceilGems(0)).toBe(0);
    expect(ceilGems(0.01)).toBe(1);
    expect(ceilGems(2.0000000000001)).toBe(2);
    expect(ceilGems(0.1 + 0.2 + 0.7)).toBe(1);
    expect(ceilGems(2.4)).toBe(3);
  });

  it("shows one decimal, rounded up", () => {
    expect(formatGems(0)).toBe("0 gems");
    expect(formatGems(0.04)).toBe("< 1 gem"); // a sliver
    expect(formatGems(0.1)).toBe("1 gem"); // anything else under one gem is one
    expect(formatGems(0.99)).toBe("1 gem");
    expect(formatGems(1)).toBe("1 gem");
    expect(formatGems(1.01)).toBe("2 gems"); // whole gems, rounded up
    expect(formatGems(1234.56)).toBe("1,235 gems");
  });
});

describe("months", () => {
  it("names months in UTC and steps back across a year", () => {
    expect(billingMonth(new Date(Date.UTC(2026, 10, 30, 23, 59)))).toBe("2026-11");
    expect(previousBillingMonth("2026-01")).toBe("2025-12");
    expect(["2026-12", "2027-02", "2028-02", "2027-04"].map(daysInBillingMonth)).toEqual([31, 28, 29, 30]);
  });

  it("measures how far through the month we are", () => {
    expect(monthProgress("2026-11", new Date(Date.UTC(2026, 10, 1)))).toBe(0);
    expect(monthProgress("2026-11", new Date(Date.UTC(2026, 10, 16)))).toBe(0.5);
    expect(monthProgress("2026-10", new Date(Date.UTC(2026, 10, 16)))).toBe(1);
  });
});
