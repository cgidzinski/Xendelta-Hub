import { describe, it, expect } from "vitest";
import { readStored } from "../hooks/useLocalStorageState";
import {
  BACKGROUND_LABELS,
  backgroundSupportOf,
  blurAmount,
  CAMERA_BACKGROUNDS,
  coverRect,
  FrameGate,
  isCameraBackground,
  isMediapipeMetrics,
  isPreset,
  maskAlpha,
  maskSize,
  MAX_BACKGROUND_FPS,
  MIN_BACKGROUND_FPS,
} from "./cameraBackground";

const storage = (raw: string | null) => ({ getItem: () => raw, setItem: () => undefined });

describe("the remembered background", () => {
  it("reads back each choice", () => {
    for (const choice of CAMERA_BACKGROUNDS) {
      expect(readStored(storage(JSON.stringify(choice)), "call.background", isCameraBackground, "off")).toBe(choice);
    }
  });

  it("is off when nothing, or something unknown, was kept", () => {
    expect(readStored(storage(null), "call.background", isCameraBackground, "off")).toBe("off");
    expect(readStored(storage('"sparkles"'), "call.background", isCameraBackground, "off")).toBe("off");
    expect(readStored(storage("{bad json"), "call.background", isCameraBackground, "off")).toBe("off");
    expect(readStored(storage("3"), "call.background", isCameraBackground, "off")).toBe("off");
  });

  it("has a label for every choice", () => {
    for (const choice of CAMERA_BACKGROUNDS) expect(BACKGROUND_LABELS[choice]).toBeTruthy();
  });

  it("blurs only for the blurs, stronger for the strong one", () => {
    expect(blurAmount("off")).toBeNull();
    expect(blurAmount("image-blue")).toBeNull();
    expect(blurAmount("blur-strong")!).toBeGreaterThan(blurAmount("blur-light")!);
    expect(isPreset("image-blue")).toBe(true);
    expect(isPreset("image-own")).toBe(false);
  });
});

describe("whether this browser can change the background", () => {
  const full = { captureStream: true, webgl: true, webAssembly: true, cores: 8, memoryGb: 8 };

  it("can with everything it needs", () => {
    expect(backgroundSupportOf(full)).toBe("ok");
    expect(backgroundSupportOf({ captureStream: true, webgl: true, webAssembly: true })).toBe("ok");
  });

  it("can't without a canvas track, WebGL or WebAssembly", () => {
    expect(backgroundSupportOf({ ...full, captureStream: false })).toBe("unsupported");
    expect(backgroundSupportOf({ ...full, webgl: false })).toBe("unsupported");
    expect(backgroundSupportOf({ ...full, webAssembly: false })).toBe("unsupported");
  });

  it("calls a device with two cores or under 2 GB slow", () => {
    expect(backgroundSupportOf({ ...full, cores: 2 })).toBe("slow");
    expect(backgroundSupportOf({ ...full, memoryGb: 1 })).toBe("slow");
    expect(backgroundSupportOf({ ...full, cores: 4, memoryGb: 2 })).toBe("ok");
    // An unknown count (0) isn't taken as a slow device.
    expect(backgroundSupportOf({ ...full, cores: 0 })).toBe("ok");
  });
});

describe("which frames are processed", () => {
  it("never goes faster than the camera or the cap", () => {
    const gate = new FrameGate(30);
    expect(gate.interval()).toBeCloseTo(1000 / 30);
    expect(new FrameGate(60).interval()).toBeCloseTo(1000 / MAX_BACKGROUND_FPS);
    expect(new FrameGate(15).interval()).toBeCloseTo(1000 / 15);
    expect(new FrameGate(0).interval()).toBeCloseTo(1000 / MAX_BACKGROUND_FPS);
  });

  it("takes the first frame, skips ones too soon after, and allows a little jitter", () => {
    const gate = new FrameGate(30);
    expect(gate.ready(0)).toBe(true);
    gate.done(0, 5);
    expect(gate.ready(10)).toBe(false);
    expect(gate.ready(31)).toBe(true);
    expect(gate.ready(34)).toBe(true);
  });

  it("slows down when frames take long, but not below the floor", () => {
    const gate = new FrameGate(30);
    let t = 0;
    for (let i = 0; i < 30; i++) {
      gate.done(t, t + 40);
      t += 100;
    }
    expect(gate.interval()).toBeGreaterThan(70);
    for (let i = 0; i < 30; i++) {
      gate.done(t, t + 500);
      t += 1000;
    }
    expect(gate.interval()).toBe(1000 / MIN_BACKGROUND_FPS);
  });

  it("speeds back up when frames are quick again", () => {
    const gate = new FrameGate(30);
    let t = 0;
    for (let i = 0; i < 20; i++) gate.done((t += 100), t + 60);
    for (let i = 0; i < 40; i++) gate.done((t += 100), t + 2);
    expect(gate.interval()).toBeCloseTo(1000 / 30);
  });
});

describe("the mask", () => {
  it("is clear on background, solid on the person, and eases towards the new frame", () => {
    const out = new Uint8ClampedArray(3 * 4);
    maskAlpha([0.1, 0.5, 0.95], out);
    expect(out[3]).toBe(0);
    expect(out[7]).toBeGreaterThan(60);
    expect(out[7]).toBeLessThan(110);
    expect(out[11]).toBe(166); // 65% of the way from nothing
    for (let i = 0; i < 20; i++) maskAlpha([0.1, 0.5, 0.95], out);
    expect(out[11]).toBeGreaterThanOrEqual(254);
    expect(out[3]).toBe(0);
  });

  it("is worked out small, keeping the camera's shape", () => {
    expect(maskSize(1280, 720)).toEqual({ width: 256, height: 144 });
    expect(maskSize(720, 1280)).toEqual({ width: 144, height: 256 });
    expect(maskSize(160, 120)).toEqual({ width: 160, height: 120 });
    expect(maskSize(0, 0)).toEqual({ width: 256, height: 256 });
  });
});

describe("a picture behind you", () => {
  it("covers the frame, cropping what overflows", () => {
    expect(coverRect({ width: 1280, height: 720 }, { width: 640, height: 360 })).toEqual({
      x: 0,
      y: 0,
      width: 640,
      height: 360,
    });
    // A square picture behind a wide frame: as wide as the frame, cropped top and bottom.
    expect(coverRect({ width: 100, height: 100 }, { width: 200, height: 100 })).toEqual({
      x: 0,
      y: -50,
      width: 200,
      height: 200,
    });
    expect(coverRect({ width: 0, height: 0 }, { width: 200, height: 100 })).toEqual({
      x: 0,
      y: 0,
      width: 200,
      height: 100,
    });
  });
});

describe("MediaPipe's metrics", () => {
  it("are recognised (and only they)", () => {
    expect(isMediapipeMetrics("https://odml.pa.googleapis.com/v1/log")).toBe(true);
    expect(isMediapipeMetrics("/api/calls/abc/join")).toBe(false);
    expect(isMediapipeMetrics("https://example.com/odml.pa.googleapis.com")).toBe(false);
  });
});
