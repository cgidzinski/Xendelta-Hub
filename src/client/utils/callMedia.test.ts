import { afterEach, describe, it, expect, vi } from "vitest";
import { CALL_BITRATE_BPS, type CallState } from "@shared/calls";
import {
  afterDeafen,
  afterMute,
  AS_SENT,
  CALL_VIDEO_QUALITIES,
  callCameraConstraints,
  callClock,
  canShareScreen,
  canShareScreenSound,
  DEFAULT_PROCESSING,
  gridColumns,
  heardVolume,
  isProcessing,
  isUserAudioMap,
  isVolume,
  LISTENING,
  micConstraints,
  newTrackName,
  preferredVideoQuality,
  staleTracks,
  tracksToPull,
  whoMoved,
  withUserAudio,
} from "./callMedia";

const call = (participants: Array<{ userId: string; sessionId: string; tracks?: any }>): CallState => ({
  conversationId: "c",
  startedAt: "2026-01-01T00:00:00Z",
  startedBy: "a",
  video: false,
  kind: "direct",
  audioBitrate: CALL_BITRATE_BPS.audio,
  userLimit: 25,
  participants: participants.map((p) => ({
    userId: p.userId,
    sessionId: p.sessionId,
    tracks: p.tracks ?? {},
    muted: false,
    deafened: false,
    cameraOn: false,
    screenOn: false,
    joinedAt: "2026-01-01T00:00:00Z",
  })),
});

describe("tracksToPull", () => {
  const c = call([
    { userId: "me", sessionId: "s-me", tracks: { audio: "a-me" } },
    { userId: "b", sessionId: "s-b", tracks: { audio: "a-b", video: "v-b" } },
    { userId: "c", sessionId: "s-c", tracks: {} },
  ]);
  it("lists what others announced, never your own, and nothing for someone who published nothing", () => {
    expect(tracksToPull(c, "me", new Set()).map((t) => t.key)).toEqual(["s-b/a-b", "s-b/v-b"]);
  });
  it("skips what was already pulled", () => {
    expect(tracksToPull(c, "me", new Set(["s-b/a-b"])).map((t) => t.key)).toEqual(["s-b/v-b"]);
  });
  it("includes a shared screen", () => {
    const withScreen = call([{ userId: "b", sessionId: "s-b", tracks: { audio: "a", screen: "sc" } }]);
    expect(tracksToPull(withScreen, "me", new Set()).map((t) => t.kind)).toEqual(["audio", "screen"]);
  });
  it("includes a shared screen's sound", () => {
    const withSound = call([{ userId: "b", sessionId: "s-b", tracks: { screen: "sc", screenAudio: "sa" } }]);
    expect(tracksToPull(withSound, "me", new Set()).map((t) => t.kind)).toEqual(["screen", "screenAudio"]);
  });
});

describe("staleTracks", () => {
  it("finds pulled tracks whose owner left or stopped publishing", () => {
    const c = call([{ userId: "b", sessionId: "s-b", tracks: { audio: "a-b" } }]);
    expect(staleTracks(c, "me", new Set(["s-b/a-b", "s-b/v-b", "s-gone/a"]))).toEqual(["s-b/v-b", "s-gone/a"]);
    expect(staleTracks(null, "me", new Set(["s-b/a-b"]))).toEqual(["s-b/a-b"]);
  });
});

describe("gridColumns", () => {
  it("grows with the number of people, and is narrower on a phone", () => {
    expect([1, 2, 4, 5, 9, 10].map((n) => gridColumns(n, false))).toEqual([1, 2, 2, 3, 3, 4]);
    expect([1, 2, 4, 5].map((n) => gridColumns(n, true))).toEqual([1, 2, 2, 3]);
  });
});

describe("callClock", () => {
  it("shows minutes and seconds, and hours when long", () => {
    expect([0, 59, 307, 3723].map(callClock)).toEqual(["0:00", "0:59", "5:07", "1:02:03"]);
  });
});

describe("track names and screen share", () => {
  it("names are different each time and safe for the server", () => {
    const a = newTrackName("audio");
    expect(a).toMatch(/^audio-[a-z0-9]{1,8}$/);
    expect(newTrackName("audio")).not.toBe(a);
  });
  it("screen share is a question for the browser", () => {
    expect(typeof canShareScreen()).toBe("boolean");
  });
  it("offers a screen's sound only where the browser can capture it", () => {
    const browser = (supported: Record<string, boolean>, getDisplayMedia: unknown = () => undefined) =>
      vi.stubGlobal("navigator", { mediaDevices: { getDisplayMedia, getSupportedConstraints: () => supported } });
    try {
      browser({ suppressLocalAudioPlayback: true });
      expect(canShareScreenSound()).toBe(true);
      browser({ echoCancellation: true });
      expect(canShareScreenSound()).toBe(false);
      browser({ suppressLocalAudioPlayback: true }, null);
      expect(canShareScreenSound()).toBe(false);
      vi.stubGlobal("navigator", {});
      expect(canShareScreenSound()).toBe(false);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("mute and deafen", () => {
  it("deafening mutes too, and undeafening leaves the microphone as it was", () => {
    expect(afterDeafen(LISTENING)).toMatchObject({ muted: true, deafened: true });
    expect(afterDeafen(afterDeafen(LISTENING))).toMatchObject({ muted: false, deafened: false });
    const muted = afterMute(LISTENING);
    expect(afterDeafen(afterDeafen(muted))).toMatchObject({ muted: true, deafened: false });
  });
  it("unmuting while deafened turns hearing back on", () => {
    expect(afterMute(afterDeafen(afterMute(LISTENING)))).toMatchObject({ muted: false, deafened: false });
  });
});

describe("microphone processing", () => {
  it("asks for the chosen processing, and for a particular microphone only when one is named", () => {
    const off = { ...DEFAULT_PROCESSING, noiseSuppression: false };
    expect(micConstraints(off)).toEqual(off);
    expect(micConstraints(off, "usb")).toEqual({ ...off, deviceId: { exact: "usb" } });
  });
  it("trusts only a complete stored setting", () => {
    expect(isProcessing(DEFAULT_PROCESSING)).toBe(true);
    expect(isProcessing({ echoCancellation: true })).toBe(false);
    expect(isProcessing(null)).toBe(false);
  });
});

describe("how I hear each person", () => {
  it("keeps a change, and forgets a person put back to normal", () => {
    const quiet = withUserAudio({}, "b", { volume: 0.5 });
    expect(withUserAudio(quiet, "b", { muted: true })).toEqual({ b: { volume: 0.5, muted: true } });
    expect(withUserAudio(quiet, "b", AS_SENT)).toEqual({});
  });
  it("rejects stored values out of range", () => {
    expect(isUserAudioMap({ b: { volume: 2, muted: false } })).toBe(true);
    expect(isUserAudioMap({ b: { volume: 9, muted: false } })).toBe(false);
    expect(isUserAudioMap({ b: null })).toBe(false);
    expect(isUserAudioMap([])).toBe(false);
  });
});

describe("call and microphone volume", () => {
  it("only remembers a volume from silent to twice as loud", () => {
    expect(isVolume(0)).toBe(true);
    expect(isVolume(1.5)).toBe(true);
    expect(isVolume(2.5)).toBe(false);
    expect(isVolume(-1)).toBe(false);
    expect(isVolume(Number.NaN)).toBe(false);
    expect(isVolume("1")).toBe(false);
  });
  it("plays a person at their own volume times the call's", () => {
    expect(heardVolume(AS_SENT, 1)).toBe(1);
    expect(heardVolume({ volume: 0.5, muted: false }, 2)).toBe(1);
    expect(heardVolume({ volume: 2, muted: false }, 0)).toBe(0);
  });
});

describe("whoMoved", () => {
  const room = (...ids: string[]) => call(ids.map((id) => ({ userId: id, sessionId: `s-${id}` })));
  it("notices others coming and going", () => {
    expect(whoMoved(room("me"), room("me", "b"), "me")).toEqual({ joined: true, left: false });
    expect(whoMoved(room("me", "b"), room("me", "c"), "me")).toEqual({ joined: true, left: true });
  });
  it("ignores me, and a change that moves nobody", () => {
    expect(whoMoved(room("b"), room("b", "me"), "me")).toEqual({ joined: false, left: false });
    expect(whoMoved(room("me", "b"), room("me", "b"), "me")).toEqual({ joined: false, left: false });
  });
});

describe("camera quality", () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each([{ type: "cellular" }, { saveData: true }])("defaults to data saver for %j", (connection) => {
    vi.stubGlobal("navigator", { connection });
    expect(preferredVideoQuality()).toBe("low");
  });

  it("uses standard quality when connection information is unavailable", () => {
    vi.stubGlobal("navigator", {});
    expect(preferredVideoQuality()).toBe("standard");
  });

  it("reduces both capture and encoder bandwidth without exceeding the standard call ceiling", () => {
    expect(callCameraConstraints("low")).toEqual({
      width: { ideal: 640, max: 640 },
      height: { ideal: 360, max: 360 },
      frameRate: { ideal: 15, max: 15 },
    });
    expect(CALL_VIDEO_QUALITIES.low.bitrate).toBeLessThan(CALL_VIDEO_QUALITIES.standard.bitrate);
    expect(CALL_VIDEO_QUALITIES.standard.bitrate).toBe(CALL_BITRATE_BPS.video);
  });
});
