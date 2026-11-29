// The small decisions a call makes, kept apart from the browser so they can be tested: which tracks to pull, how the tiles
// are laid out, and how long the call has gone on.
import type { CallState } from "@shared/calls";

export type TrackKind = "audio" | "video" | "screen";

export interface RemoteTrack {
  userId: string;
  sessionId: string;
  trackName: string;
  kind: TrackKind;
  /** `sessionId/trackName`: how a track is remembered once pulled. */
  key: string;
}

const KINDS: TrackKind[] = ["audio", "video", "screen"];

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
