import { describe, expect, it } from "vitest";
import { meterPercent, SPEAKING_PEAK } from "./audioLevel";
import {
  DEFAULT_SENSITIVITY,
  GATE,
  GATE_CLOSED,
  gateStep,
  isInputMode,
  isSensitivity,
  METER_STAGE,
  micStages,
  needsChain,
  NOISE_FILTER_SAMPLE_RATE,
  sensitivityToPeak,
  smoothing,
  type GateState,
} from "./micProcessing";

const BLOCK = 128 / 48000;

/** Run the gate over a run of block peaks, as the worklet does, and say whether it was open after each. */
function run(peaks: number[], threshold: number, from: GateState = GATE_CLOSED) {
  let state = from;
  return peaks.map((peak) => (state = gateStep(state, peak, threshold, BLOCK)).open);
}

describe("sensitivity", () => {
  it("puts the gate's line where the meter shows it", () => {
    for (const percent of [0, 10, 15, 50, 100]) expect(meterPercent(sensitivityToPeak(percent))).toBe(percent);
  });
  it("sends all the time by default, so a microphone that worked before isn't gated", () => {
    expect(DEFAULT_SENSITIVITY).toBe(0);
    expect(sensitivityToPeak(DEFAULT_SENSITIVITY)).toBe(0);
  });
  it("draws a line people can still be heard under", () => {
    expect(sensitivityToPeak(15)).toBeLessThan(SPEAKING_PEAK);
  });
  it("only trusts sensible stored values", () => {
    expect(isSensitivity(15)).toBe(true);
    expect(isSensitivity(-1)).toBe(false);
    expect(isSensitivity(101)).toBe(false);
    expect(isSensitivity("15")).toBe(false);
    expect(isInputMode("push")).toBe(true);
    expect(isInputMode("ptt")).toBe(false);
  });
});

describe("gateStep", () => {
  it("lets everything through with no line", () => {
    expect(run([0, 0, 0], 0)).toEqual([true, true, true]);
  });
  it("opens at once on a loud moment", () => {
    expect(run([0.01, 0.5], 0.1)).toEqual([false, true]);
  });
  it("holds open through a short pause so word endings aren't cut", () => {
    const holdBlocks = Math.ceil(GATE.holdMs / 1000 / BLOCK);
    const open = run([0.5, ...Array(holdBlocks - 1).fill(0)], 0.1);
    expect(open.every(Boolean)).toBe(true);
    expect(run([0.5, ...Array(holdBlocks).fill(0)], 0.1).at(-1)).toBe(false);
  });
  it("stays open while the voice hovers just under the line (hysteresis)", () => {
    const hovering = Array(1000).fill(0.1 * (GATE.closeRatio + 0.05));
    expect(run([0.5, ...hovering], 0.1).every(Boolean)).toBe(true);
    // ...but the same level doesn't open a closed gate.
    expect(run(hovering, 0.1).some(Boolean)).toBe(false);
  });
  it("starts the hold again when the voice comes back", () => {
    const half = Math.floor(GATE.holdMs / 1000 / BLOCK / 2);
    const quiet = Array(half).fill(0);
    expect(run([0.5, ...quiet, 0.5, ...quiet, ...quiet.slice(1)], 0.1).every(Boolean)).toBe(true);
  });
});

describe("smoothing", () => {
  it("gets most of the way in the time given", () => {
    const rate = smoothing(10, 48000);
    let level = 0;
    for (let i = 0; i < 480; i++) level += (1 - level) * rate;
    expect(level).toBeGreaterThan(0.6);
    expect(level).toBeLessThan(0.7);
  });
});

describe("the microphone chain", () => {
  const plain = { gain: 1, threshold: 0, pushToTalk: false, denoise: false };
  it("sends the microphone untouched when nothing needs a chain", () => {
    expect(needsChain(plain)).toBe(false);
    expect(needsChain({ ...plain, gain: 1.5 })).toBe(true);
    expect(needsChain({ ...plain, threshold: 0.02 })).toBe(true);
    expect(needsChain({ ...plain, pushToTalk: true })).toBe(true);
    expect(needsChain({ ...plain, denoise: true })).toBe(true);
  });
  it("runs volume, then the gate, then push to talk, with the meter before the gate", () => {
    const stages = micStages({ denoise: false });
    expect(stages).toEqual(["microphone", "volume", "gate", "pushToTalk", "sent"]);
    expect(stages.indexOf(METER_STAGE)).toBeLessThan(stages.indexOf("gate"));
    expect(stages.indexOf("volume")).toBeLessThanOrEqual(stages.indexOf(METER_STAGE));
  });
  it("puts the noise filter first, so the volume, the meter and the gate hear the filtered voice", () => {
    const stages = micStages({ denoise: true });
    expect(stages).toEqual(["microphone", "noiseFilter", "volume", "gate", "pushToTalk", "sent"]);
    expect(stages.indexOf("noiseFilter")).toBeLessThan(stages.indexOf(METER_STAGE));
  });
  it("runs the filter at the only rate it works at", () => {
    expect(NOISE_FILTER_SAMPLE_RATE).toBe(48000);
  });
});
