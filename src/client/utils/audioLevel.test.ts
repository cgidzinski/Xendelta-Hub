import { describe, expect, it } from "vitest";
import { meterPercent, peakOf, SPEAKING_PEAK } from "./audioLevel";

describe("peakOf", () => {
  it("is silent at the midpoint and full at either end", () => {
    expect(peakOf(new Uint8Array([128, 128, 128]))).toBe(0);
    expect(peakOf(new Uint8Array([128, 0, 128]))).toBe(1);
    expect(peakOf(new Uint8Array([128, 160, 96]))).toBe(0.25);
  });
  it("hears ordinary talking above the speaking threshold", () => {
    expect(peakOf(new Uint8Array([128, 140]))).toBeGreaterThan(SPEAKING_PEAK);
    expect(peakOf(new Uint8Array([128, 130]))).toBeLessThan(SPEAKING_PEAK);
  });
});

describe("meterPercent", () => {
  it("stretches quiet sound so talking fills most of the meter", () => {
    expect(meterPercent(0)).toBe(0);
    expect(meterPercent(0.25)).toBe(50);
    expect(meterPercent(1)).toBe(100);
  });
  it("follows the microphone volume and never overflows", () => {
    expect(meterPercent(0.25, 0)).toBe(0);
    expect(meterPercent(0.125, 2)).toBe(50);
    expect(meterPercent(0.8, 2)).toBe(100);
    expect(meterPercent(-1)).toBe(0);
  });
});
