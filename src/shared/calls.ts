// Voice and video calls, shared by the server and the client. Media goes through Cloudflare Realtime (an SFU: every
// person sends their tracks once and receives everyone else's), and our server only hands out sessions, relays the
// signalling to Cloudflare with its secret, and keeps track of who is in which call.

/** The most people in one call. */
export const CALL_MAX_PARTICIPANTS = 25;
/**
 * The most each kind of media a person sends can use, in bits per second. The client holds its encoders to these
 * (`maxBitrate`), and the server bills calls from them (calls/meter.ts), so a call's cost is an upper bound.
 */
export const CALL_BITRATE_BPS = { audio: 32_000, video: 1_500_000, screen: 2_500_000, screenAudio: 64_000 } as const;
/**
 * The sound qualities a voice channel can choose for everyone's microphone, in bits per second. The standard one is
 * `CALL_BITRATE_BPS.audio`, used by every other call; the best stays well inside what the call service carries for one voice.
 */
export const VOICE_BITRATE_OPTIONS = [
  { bps: 16_000, label: "Data saver (16 kbps)" },
  { bps: CALL_BITRATE_BPS.audio, label: "Standard (32 kbps)" },
  { bps: 64_000, label: "High (64 kbps)" },
  { bps: 96_000, label: "Very high (96 kbps)" },
  { bps: 128_000, label: "Best (128 kbps)" },
] as const;

/** The sound quality a voice channel's calls use (a stored 0, or none, is the standard one). */
export const voiceBitrate = (stored: number | undefined) => stored || CALL_BITRATE_BPS.audio;

/** How many people a voice channel lets in at once, where it sets a limit (a stored 0, or none, is no limit of its own). */
export const voiceUserLimit = (stored: number | undefined) =>
  stored ? Math.min(stored, CALL_MAX_PARTICIPANTS) : CALL_MAX_PARTICIPANTS;

/** How often a running call is metered and its payers checked. */
export const CALL_METER_SECONDS = 30;
/** Nobody is billed for more than this in one call: a tab that never said goodbye is taken out after it. */
export const CALL_MAX_SESSION_SECONDS = 4 * 60 * 60;
/** How long a call rings, with nobody else joining, before it counts as missed. */
export const CALL_RING_SECONDS = 45;

/** The names a person gave the tracks they publish (the others ask Cloudflare for them by name). */
export interface CallTracks {
  audio?: string;
  video?: string;
  screen?: string;
  /** The sound of a shared screen (a tab or the whole computer), where the browser can capture it. */
  screenAudio?: string;
}

export interface CallParticipant {
  userId: string;
  /** Their Cloudflare session: the others pull their tracks from it. */
  sessionId: string;
  tracks: CallTracks;
  muted: boolean;
  /** They have turned off the call's sound for themselves (and so their microphone too). */
  deafened: boolean;
  cameraOn: boolean;
  screenOn: boolean;
  joinedAt: string;
}

/** A call in progress in one chat (or voice channel). */
export interface CallState {
  conversationId: string;
  startedAt: string;
  startedBy: string;
  /** A call between two people, in a group chat, or in a voice channel of a community. */
  kind: "direct" | "group" | "voice";
  /** Started as a video call (the camera was asked for). */
  video: boolean;
  /** What everyone's microphone is held to, in bits per second (a voice channel can choose; see VOICE_BITRATE_OPTIONS). */
  audioBitrate: number;
  /** The most people let in at once: CALL_MAX_PARTICIPANTS, or fewer where a voice channel says so. */
  userLimit: number;
  participants: CallParticipant[];
}

export interface IceServer {
  urls: string | string[];
  username?: string;
  credential?: string;
}

/** What the join route answers: your Cloudflare session, the ICE servers to use, and the call so far. */
export interface JoinedCall {
  sessionId: string;
  /** Names and pictures of the people in the call. */
  people: import("./chat").ChatPerson[];
  iceServers: IceServer[];
  call: CallState;
}

/** A track a client asks Cloudflare to publish (`local`) or to pull from another person (`remote`). */
export type CallTrackRequest =
  { location: "local"; mid: string; trackName: string } | { location: "remote"; sessionId: string; trackName: string };

export interface SessionDescription {
  type: "offer" | "answer";
  sdp: string;
}

/** Cloudflare's answer to a publish or pull, passed on unchanged. */
export interface CallTracksResult {
  sessionDescription?: SessionDescription;
  requiresImmediateRenegotiation?: boolean;
  tracks?: Array<{ trackName?: string; mid?: string; errorCode?: string; errorDescription?: string }>;
}
