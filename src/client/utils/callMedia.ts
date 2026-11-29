// The small decisions a call makes, kept apart from the browser so they can be tested: which tracks to pull, how the tiles
// are laid out, and how long the call has gone on.
import { CALL_BITRATE_BPS, type CallState } from "@shared/calls";

export type TrackKind = "audio" | "video" | "screen" | "screenAudio";

export interface RemoteTrack {
  userId: string;
  sessionId: string;
  trackName: string;
  kind: TrackKind;
  /** `sessionId/trackName`: how a track is remembered once pulled. */
  key: string;
}

const KINDS: TrackKind[] = ["audio", "video", "screen", "screenAudio"];

/** A name for a track we publish; the others ask Cloudflare for it by this name. */
export const newTrackName = (kind: TrackKind) => `${kind}-${Math.random().toString(36).slice(2, 10)}`;

/** The tracks other people announced that we haven't pulled yet. */
export function tracksToPull(call: CallState, meId: string, pulled: ReadonlySet<string>): RemoteTrack[] {
  const out: RemoteTrack[] = [];
  for (const p of call.participants) {
    if (p.userId === meId) continue;
    for (const kind of KINDS) {
      const trackName = p.tracks[kind];
      if (!trackName) continue;
      const key = `${p.sessionId}/${trackName}`;
      if (!pulled.has(key)) out.push({ userId: p.userId, sessionId: p.sessionId, trackName, kind, key });
    }
  }
  return out;
}

/** Pulled tracks whose owner has left the call or stopped publishing them (so their streams can be dropped). */
export function staleTracks(call: CallState | null, meId: string, pulled: ReadonlySet<string>): string[] {
  const live = new Set<string>();
  for (const p of call?.participants ?? []) {
    if (p.userId === meId) continue;
    for (const kind of KINDS) if (p.tracks[kind]) live.add(`${p.sessionId}/${p.tracks[kind]}`);
  }
  return [...pulled].filter((key) => !live.has(key));
}

/** How many columns of tiles for this many (a phone gets fewer). */
export function gridColumns(count: number, narrow: boolean): number {
  if (count <= 1) return 1;
  if (narrow) return count <= 4 ? 2 : 3;
  if (count <= 4) return 2;
  if (count <= 9) return 3;
  return 4;
}

/** "5:07" or "1:02:03". */
export function callClock(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

/** Whether this browser can play a call through a chosen speaker (not Safari or any iOS browser). */
export const canChooseSpeaker = () =>
  typeof HTMLMediaElement !== "undefined" && "setSinkId" in HTMLMediaElement.prototype;

/** Whether this browser can share its screen (not iOS, and few phones). */
export const canShareScreen = () => typeof navigator !== "undefined" && !!navigator.mediaDevices?.getDisplayMedia;

/**
 * Whether this browser can send a shared screen's sound too: Chrome and Edge on a computer (a tab's sound anywhere, the
 * whole computer's on Windows and ChromeOS). Firefox and Safari share pictures only. Those browsers are told apart by a
 * setting only they know, which keeps a shared tab's sound from also playing on the sharer's own speakers.
 */
export const canShareScreenSound = () => {
  if (!canShareScreen()) return false;
  const known = navigator.mediaDevices.getSupportedConstraints?.() as Record<string, boolean> | undefined;
  return !!known?.suppressLocalAudioPlayback;
};

export const CALL_VIDEO_QUALITIES = {
  standard: { label: "Standard (720p)", width: 1280, height: 720, frameRate: 30, bitrate: CALL_BITRATE_BPS.video },
  low: { label: "Data saver (360p)", width: 640, height: 360, frameRate: 15, bitrate: 400_000 },
} as const;

export type CallVideoQuality = keyof typeof CALL_VIDEO_QUALITIES;

export function preferredVideoQuality(): CallVideoQuality {
  if (typeof navigator === "undefined") return "standard";
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean; type?: string } }).connection;
  return connection?.saveData || connection?.type === "cellular" ? "low" : "standard";
}

export function callCameraConstraints(quality: CallVideoQuality): MediaTrackConstraints {
  const { width, height, frameRate } = CALL_VIDEO_QUALITIES[quality];
  return {
    width: { ideal: width, max: width },
    height: { ideal: height, max: height },
    frameRate: { ideal: frameRate, max: frameRate },
  };
}

/** My side of the sound in a call. `mutedBefore` is how the microphone was when I deafened, to put it back. */
export interface MyAudio {
  muted: boolean;
  deafened: boolean;
  mutedBefore: boolean;
}

export const LISTENING: MyAudio = { muted: false, deafened: false, mutedBefore: false };

/** The mute button. Unmuting while deafened turns hearing back on too: nobody talks without being able to hear. */
export const afterMute = (a: MyAudio): MyAudio =>
  a.deafened ? { ...a, muted: false, deafened: false } : { ...a, muted: !a.muted };

/** The deafen button. Deafening mutes as well; undoing it leaves the microphone as it was before. */
export const afterDeafen = (a: MyAudio): MyAudio =>
  a.deafened ? { ...a, muted: a.mutedBefore, deafened: false } : { muted: true, deafened: true, mutedBefore: a.muted };

/** What the browser does to the microphone's sound before it is sent. */
export interface AudioProcessing {
  echoCancellation: boolean;
  noiseSuppression: boolean;
  autoGainControl: boolean;
}

export const DEFAULT_PROCESSING: AudioProcessing = {
  echoCancellation: true,
  noiseSuppression: true,
  autoGainControl: true,
};

export const isProcessing = (v: unknown): v is AudioProcessing =>
  typeof v === "object" &&
  v !== null &&
  Object.keys(DEFAULT_PROCESSING).every((k) => typeof (v as Record<string, unknown>)[k] === "boolean");

/** What to ask the browser for: a microphone (a particular one, if named) with this processing. */
export const micConstraints = (processing: AudioProcessing, deviceId?: string): MediaTrackConstraints => ({
  ...processing,
  ...(deviceId ? { deviceId: { exact: deviceId } } : {}),
});

/** How I hear one other person: their volume (1 is as sent, up to 2) and whether I have silenced them for myself. */
export interface UserAudio {
  volume: number;
  muted: boolean;
}

export const MAX_USER_VOLUME = 2;
export const AS_SENT: UserAudio = { volume: 1, muted: false };

export type UserAudioMap = Record<string, UserAudio>;

/** A remembered volume: my microphone's, or everyone else's together (1 is as it is, up to 2). */
export const isVolume = (v: unknown): v is number =>
  typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= MAX_USER_VOLUME;

/** How loud one person plays for me: the volume I gave them times the one I gave the whole call. */
export const heardVolume = (person: UserAudio, callVolume: number) => person.volume * callVolume;

export const isUserAudioMap = (v: unknown): v is UserAudioMap =>
  typeof v === "object" &&
  v !== null &&
  !Array.isArray(v) &&
  Object.values(v).every(
    (u) => typeof u?.muted === "boolean" && u.volume >= 0 && u.volume <= MAX_USER_VOLUME && Number.isFinite(u.volume),
  );

/** The map with one person changed. Someone back to normal is dropped, so it only holds real choices. */
export function withUserAudio(all: UserAudioMap, userId: string, change: Partial<UserAudio>): UserAudioMap {
  const next = { ...AS_SENT, ...all[userId], ...change };
  const { [userId]: _old, ...rest } = all;
  return next.volume === AS_SENT.volume && !next.muted ? rest : { ...rest, [userId]: next };
}

/** Whether anyone other than me came into the call, or went out of it, between two views of it. */
export function whoMoved(before: CallState, after: CallState, meId: string): { joined: boolean; left: boolean } {
  const ids = (call: CallState) => new Set(call.participants.map((p) => p.userId).filter((id) => id !== meId));
  const was = ids(before);
  const now = ids(after);
  return { joined: [...now].some((id) => !was.has(id)), left: [...was].some((id) => !now.has(id)) };
}
