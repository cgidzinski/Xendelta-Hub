import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useSnackbar } from "notistack";
import { useTheme } from "@mui/material/styles";
import type { CallState, CallTracks, JoinedCall } from "@shared/calls";
import type { ChatPerson } from "@shared/chat";
import { api } from "../config/api";
import { useAuth } from "./AuthContext";
import { useRealtime } from "../hooks/useRealtime";
import { useLocalStorageState } from "../hooks/useLocalStorageState";
import { useSpeaking } from "../hooks/calls/useSpeaking";
import { callKeys } from "../hooks/calls/keys";
import { CallSession } from "../utils/callSession";
import {
  afterDeafen,
  afterMute,
  CALL_VIDEO_QUALITIES,
  callCameraConstraints,
  canShareScreenSound,
  DEFAULT_PROCESSING,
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
  type AudioProcessing,
  type CallVideoQuality,
  type MyAudio,
  type TrackKind,
  type UserAudio,
  type UserAudioMap,
} from "../utils/callMedia";
import { mediaErrorText, type MediaWanted } from "../utils/mediaErrors";
import { playCallSound } from "../utils/callSounds";
import { buildMicChain, closeMicAudio, type MicChain } from "../utils/micChain";
import {
  DEFAULT_SENSITIVITY,
  isInputMode,
  isSensitivity,
  needsChain,
  sensitivityToPeak,
  type InputMode,
  type MicChainOptions,
} from "../utils/micProcessing";
import { DEFAULT_PTT_KEY, isPttKey, pttAction } from "../utils/pushToTalk";
import {
  backgroundSupport,
  blurAmount,
  isCameraBackground,
  isPreset,
  type CameraBackground,
} from "../utils/cameraBackground";
import { loadOwnPicture, paintPreset } from "../utils/backgroundPictures";
import type { BackgroundEffect, BackgroundLook } from "../utils/backgroundEffect";

export interface RemoteStreams {
  audio?: MediaStream;
  video?: MediaStream;
  screen?: MediaStream;
  /** The sound of the screen they share. */
  screenAudio?: MediaStream;
}

export interface IncomingCall {
  conversationId: string;
  fromUserId: string;
  fromName: string;
  video: boolean;
}

interface CallContextType {
  /** Whether calls are set up on this server. */
  enabled: boolean;
  /** The call I am in (null when I'm not in one). */
  active: { conversationId: string; call: CallState | null; connecting: boolean; connection: "ok" | "lost" } | null;
  /** My own camera/microphone picture, and what I'm sharing. */
  local: { stream: MediaStream | null; screen: MediaStream | null };
  remote: Map<string, RemoteStreams>;
  muted: boolean;
  /** I hear nothing from the call (and my microphone is off). */
  deafened: boolean;
  cameraOn: boolean;
  screenOn: boolean;
  speaking: ReadonlySet<string>;
  videoQuality: CallVideoQuality;
  setVideoQuality: (quality: CallVideoQuality) => Promise<void>;
  /** Someone is calling me. */
  incoming: IncomingCall | null;
  /** Whether the full-screen call view is showing (otherwise a small pill). */
  expanded: boolean;
  setExpanded: (value: boolean) => void;
  join: (conversationId: string, video: boolean) => Promise<void>;
  leave: (quiet?: boolean) => Promise<void>;
  decline: () => Promise<void>;
  toggleMute: () => void;
  toggleDeafen: () => void;
  toggleCamera: () => Promise<void>;
  toggleScreen: () => Promise<void>;
  /** Use another microphone or camera (by device id) for the rest of the call. */
  switchDevice: (kind: "audio" | "video", deviceId: string) => Promise<void>;
  /** The speaker calls play through (a device id; empty for the system's default). Remembered in this browser. */
  speakerId: string;
  setSpeaker: (deviceId: string) => void;
  /** Noise suppression and the like for my microphone. Remembered in this browser. */
  processing: AudioProcessing;
  setProcessing: (next: AudioProcessing) => void;
  /** How I hear particular people (by user id). Remembered in this browser. */
  userAudio: UserAudioMap;
  setUserAudio: (userId: string, change: Partial<UserAudio>) => void;
  /** Whether a sound plays when someone joins or leaves my call. Remembered in this browser. */
  sounds: boolean;
  setSounds: (on: boolean) => void;
  /** How loud my microphone is sent (1 is as it is, up to 2). Remembered in this browser. */
  inputVolume: number;
  setInputVolume: (volume: number) => void;
  /** How loud the whole call plays for me, on top of each person's own volume. Remembered in this browser. */
  outputVolume: number;
  setOutputVolume: (volume: number) => void;
  /** Send a shared screen's sound with it, where the browser can (see canShareScreenSound). Remembered in this browser. */
  screenSound: boolean;
  setScreenSound: (on: boolean) => void;
  /** Voice activity (sent while I talk above the sensitivity line) or push to talk. Remembered in this browser. */
  inputMode: InputMode;
  setInputMode: (mode: InputMode) => void;
  /** The voice-activity line, on the microphone meter's 0-100 scale (0 sends all the time). Remembered in this browser. */
  sensitivity: number;
  setSensitivity: (percent: number) => void;
  /** The push-to-talk key (a KeyboardEvent.code). Remembered in this browser. */
  pttKey: string;
  setPttKey: (code: string) => void;
  /** Whether push to talk is held (by the key, or the Talk button). */
  talking: boolean;
  setTalking: (on: boolean) => void;
  /** My microphone as the meter should show it: after its volume, before the gate. Null when it is sent untouched. */
  micMonitor: MediaStream | null;
  /** The stronger noise filter (RNNoise) on my microphone, on top of the browser's own. Remembered in this browser. */
  noiseFilter: boolean;
  setNoiseFilter: (on: boolean) => void;
  /** What goes behind me on camera: nothing, a blur or a picture (utils/cameraBackground). Remembered in this browser. */
  background: CameraBackground;
  setBackground: (next: CameraBackground) => void;
  /** The camera in use (a device id). What is sent may be a processed picture, which has none of its own. */
  cameraId?: string;
}

const isString = (v: unknown): v is string => typeof v === "string";
const isBoolean = (v: unknown): v is boolean => typeof v === "boolean";
const NOBODY_CHANGED: UserAudioMap = {};

const CallContext = createContext<CallContextType | undefined>(undefined);

/** A failed microphone or camera says what to do about it (see utils/mediaErrors); anything else says what went wrong. */
const errorText = (e: any, fallback: string, wanted?: MediaWanted) =>
  (wanted && mediaErrorText(e, wanted)) || e?.response?.data?.message || e?.message || fallback;

/**
 * The call the person is in, kept at the root of the app so it survives moving around. It owns the connection
 * (utils/callSession), the microphone, camera and screen, pulls other people's tracks as they announce them, and shows
 * a call coming in. The screens in components/calls draw it.
 */
export function CallProvider({ children }: { children: ReactNode }) {
  const { isAuthenticated, user: authUser } = useAuth();
  // The provider sits above the sign-in gate, so there may be no user yet.
  const user = { id: authUser?.id ?? "" };
  const { enqueueSnackbar } = useSnackbar();
  const queryClient = useQueryClient();

  const status = useQuery({
    queryKey: callKeys.status(),
    queryFn: async () => (await api.get<{ enabled: boolean }>("/api/calls/status")).enabled,
    enabled: isAuthenticated,
    staleTime: Infinity,
    retry: false,
  });

  const [active, setActive] = useState<CallContextType["active"]>(null);
  const [remote, setRemote] = useState<Map<string, RemoteStreams>>(new Map());
  const [local, setLocal] = useState<CallContextType["local"]>({ stream: null, screen: null });
  const [audio, setAudio] = useState<MyAudio>(LISTENING);
  const { muted, deafened } = audio;
  // The latest value, for steps that finish after a wait (switching a device, reconnecting).
  const audioRef = useRef(audio);
  const [cameraOn, setCameraOn] = useState(false);
  const [screenOn, setScreenOn] = useState(false);
  const [incoming, setIncoming] = useState<IncomingCall | null>(null);
  const [expanded, setExpanded] = useState(true);
  const [videoQuality, setQuality] = useState(preferredVideoQuality);
  const quality = useRef(videoQuality);
  const [speakerId, setSpeaker] = useLocalStorageState("call.speaker", "", isString);
  const [processing, storeProcessing] = useLocalStorageState("call.processing", DEFAULT_PROCESSING, isProcessing);
  const processingRef = useRef(processing);
  // Microphone changes run one at a time: two at once would leave one of them open.
  const micQueue = useRef<Promise<unknown>>(Promise.resolve());
  const [sounds, setSounds] = useLocalStorageState("call.sounds", true, isBoolean);
  const [userAudio, storeUserAudio] = useLocalStorageState("call.users", NOBODY_CHANGED, isUserAudioMap);
  const [inputVolume, storeInputVolume] = useLocalStorageState("call.inputVolume", 1, isVolume);
  const inputVolumeRef = useRef(inputVolume);
  const [outputVolume, setOutputVolume] = useLocalStorageState("call.outputVolume", 1, isVolume);
  const [screenSound, setScreenSound] = useLocalStorageState("call.screenSound", true, isBoolean);
  const [inputMode, storeInputMode] = useLocalStorageState<InputMode>("call.inputMode", "voice", isInputMode);
  const [sensitivity, storeSensitivity] = useLocalStorageState("call.sensitivity", DEFAULT_SENSITIVITY, isSensitivity);
  const [pttKey, setPttKey] = useLocalStorageState("call.pttKey", DEFAULT_PTT_KEY, isPttKey);
  const [talking, setTalkingState] = useState(false);
  // The latest of each, for the microphone chain (which outlives renders).
  const inputModeRef = useRef(inputMode);
  const sensitivityRef = useRef(sensitivity);
  const talkingRef = useRef(false);
  const [noiseFilter, storeNoiseFilter] = useLocalStorageState("call.noiseFilter", false, isBoolean);
  const noiseFilterRef = useRef(noiseFilter);
  // What the others receive from my microphone (for my own speaking ring), and what the meter reads.
  const [sentStream, setSentStream] = useState<MediaStream | null>(null);
  const [micMonitor, setMicMonitor] = useState<MediaStream | null>(null);
  const [background, storeBackground] = useLocalStorageState("call.background", "off", isCameraBackground);
  const backgroundRef = useRef(background);
  // The built-in backgrounds are painted in the theme's colours.
  const { palette: themePalette } = useTheme();
  const palette = useRef(themePalette);
  palette.current = themePalette;
  const setUserAudio = useCallback(
    (userId: string, change: Partial<UserAudio>) => storeUserAudio(withUserAudio(userAudio, userId, change)),
    [storeUserAudio, userAudio],
  );
  const speaking = useSpeaking([
    // What the others hear, so a closed gate or an unheld push-to-talk key doesn't light my ring.
    { id: user.id, stream: muted || inputVolume === 0 ? null : (sentStream ?? local.stream) },
    ...[...remote].map(([id, streams]) => ({ id, stream: streams.audio })),
  ]);

  const activeRef = useRef(active);
  activeRef.current = active;
  const session = useRef<CallSession | null>(null);
  const lostTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const retries = useRef(0);
  const rejoin = useRef<(() => void) | null>(null);
  const attempt = useRef<symbol | null>(null);
  const joinRequest = useRef<Promise<JoinedCall> | null>(null);
  const leaving = useRef(false);
  const conversation = useRef<string | null>(null);
  const names = useRef<CallTracks>({});
  const pulled = useRef(new Set<string>());
  const mic = useRef<MediaStream | null>(null);
  const camera = useRef<MediaStream | null>(null);
  const screen = useRef<MediaStream | null>(null);
  const cameraDevice = useRef<string | undefined>(undefined);
  const cameraBusy = useRef<symbol | null>(null);
  const screenBusy = useRef<symbol | null>(null);
  // The microphone through its volume, gate and push to talk (utils/micChain). Without any of them its own track is sent.
  const chain = useRef<MicChain | undefined>(undefined);
  // The camera's background (utils/backgroundEffect), loaded the first time a call needs it. `sentVideo` is the camera
  // track being sent: the camera's own, or the processed one.
  const effect = useRef<Promise<BackgroundEffect> | null>(null);
  const effectReady = useRef<BackgroundEffect | null>(null);
  const effectBroken = useRef(false);
  const sentVideo = useRef<MediaStreamTrack | null>(null);
  const videoQueue = useRef<Promise<unknown>>(Promise.resolve());
  const refreshCameraRef = useRef<() => void>(() => undefined);

  const chainOptions = useCallback(
    (): MicChainOptions => ({
      gain: inputVolumeRef.current,
      threshold: inputModeRef.current === "voice" ? sensitivityToPeak(sensitivityRef.current) : 0,
      pushToTalk: inputModeRef.current === "push",
      denoise: noiseFilterRef.current,
    }),
    [],
  );

  /** Show what is being sent: my speaking ring follows it, and the meter reads the chain. */
  const showSent = useCallback((track: MediaStreamTrack | undefined) => {
    setSentStream((s) => (s?.getAudioTracks()[0] === track ? s : track ? new MediaStream([track]) : null));
    setMicMonitor(chain.current?.monitor ?? null);
  }, []);

  /**
   * The microphone track to send, for the open microphone and its settings. A setting changes the chain in place; only a
   * new microphone, the noise filter going on or off, or needing a chain at all builds another. Run it on the microphone
   * queue.
   */
  const sendable = useCallback(async (): Promise<MediaStreamTrack | undefined> => {
    const raw = mic.current?.getAudioTracks()[0];
    const options = chainOptions();
    const current = chain.current;
    if (current && current.raw === raw && current.denoised === options.denoise && needsChain(options)) {
      current.apply(options, talkingRef.current);
      return current.track;
    }
    if (!raw || !needsChain(options)) {
      current?.close();
      chain.current = undefined;
      return raw;
    }
    // The old chain keeps sending while the new one loads (the noise filter takes a moment the first time).
    const built = await buildMicChain(raw, options, talkingRef.current).catch(() => undefined);
    current?.close();
    chain.current = undefined;
    // The call ended, or the microphone changed, while it was building.
    if (mic.current?.getAudioTracks()[0] !== raw) {
      built?.close();
      return mic.current?.getAudioTracks()[0];
    }
    if (options.denoise && !built?.denoised) {
      noiseFilterRef.current = false;
      storeNoiseFilter(false);
      enqueueSnackbar("The stronger noise filter doesn't work in this browser.", { variant: "warning" });
    }
    built?.apply(chainOptions(), talkingRef.current);
    chain.current = built;
    return built?.track ?? raw;
  }, [chainOptions, enqueueSnackbar, storeNoiseFilter]);

  /** Run a microphone change after the ones before it: two at once would leave one of them open. */
  const onMicQueue = useCallback(<T,>(step: () => Promise<T>): Promise<T> => {
    const run = micQueue.current.then(step);
    micQueue.current = run.catch(() => undefined);
    return run;
  }, []);

  const say = useCallback(
    (conversationId: string, change: Record<string, unknown>) =>
      api.put(`/api/calls/${conversationId}/state`, change).catch(() => undefined),
    [],
  );

  const clearConnection = useCallback(() => {
    if (lostTimer.current) clearTimeout(lostTimer.current);
    lostTimer.current = null;
    const previous = session.current;
    session.current = null;
    previous?.close();
    names.current = {};
    pulled.current = new Set();
    setRemote(new Map());
  }, []);

  /** Let go of everything: the connection, the devices, the streams. */
  const cleanup = useCallback(() => {
    clearConnection();
    attempt.current = null;
    retries.current = 0;
    for (const s of [mic, camera, screen]) {
      s.current?.getTracks().forEach((t) => t.stop());
      s.current = null;
    }
    chain.current?.close();
    chain.current = undefined;
    talkingRef.current = false;
    setTalkingState(false);
    setSentStream(null);
    setMicMonitor(null);
    closeMicAudio();
    const fx = effect.current;
    effect.current = null;
    effectReady.current = null;
    effectBroken.current = false;
    sentVideo.current = null;
    void fx?.then((f) => f.close()).catch(() => undefined);
    conversation.current = null;
    cameraDevice.current = undefined;
    cameraBusy.current = null;
    screenBusy.current = null;
    setLocal({ stream: null, screen: null });
    audioRef.current = LISTENING;
    setAudio(LISTENING);
    setCameraOn(false);
    setScreenOn(false);
    setActive(null);
  }, [clearConnection]);

  /** Pull what others announced and drop what they stopped. */
  const sync = useCallback(
    async (call: CallState | null) => {
      const current = session.current;
      if (!current || !call) return;
      const gone = staleTracks(call, user.id, pulled.current);
      if (gone.length > 0) {
        for (const key of gone) pulled.current.delete(key);
        setRemote((all) => {
          const next = new Map(all);
          for (const [userId, streams] of all) {
            const owner = call.participants.find((p) => p.userId === userId);
            if (!owner) next.delete(userId);
            else
              next.set(userId, {
                audio: owner.tracks.audio ? streams.audio : undefined,
                video: owner.tracks.video ? streams.video : undefined,
                screen: owner.tracks.screen ? streams.screen : undefined,
                screenAudio: owner.tracks.screenAudio ? streams.screenAudio : undefined,
              });
          }
          return next;
        });
      }
      const wanted = tracksToPull(call, user.id, pulled.current);
      if (wanted.length === 0) return;
      wanted.forEach((t) => pulled.current.add(t.key));
      try {
        await current.pull(wanted);
      } catch {
        // Try again on the next change of the call.
        if (session.current === current) wanted.forEach((t) => pulled.current.delete(t.key));
      }
    },
    [user.id],
  );

  // The call changed (someone joined, left, muted, published): keep the chat's view and mine up to date.
  useRealtime("call:state", ({ conversationId, call }) => {
    const previous = queryClient.getQueryData<{ call: CallState | null; people: ChatPerson[] }>(
      callKeys.chat(conversationId),
    );
    queryClient.setQueryData(callKeys.chat(conversationId), { call, people: previous?.people ?? [] });
    // Someone new: fetch their name and picture.
    const known = new Set((previous?.people ?? []).map((p) => p._id));
    if (call?.participants.some((p) => !known.has(p.userId))) {
      void queryClient.invalidateQueries({ queryKey: callKeys.chat(conversationId) });
    }
    if (conversationId !== conversation.current) return;
    if (!call) {
      enqueueSnackbar("The call ended", { variant: "info" });
      cleanup();
      return;
    }
    // Say when someone leaves, and in a two-person call end it when the other person has gone.
    const before = activeRef.current?.call;
    if (before) {
      const moved = whoMoved(before, call, user.id);
      if (sounds && !audioRef.current.deafened) {
        if (moved.left) void playCallSound("leave", speakerId, outputVolume);
        else if (moved.joined) void playCallSound("join", speakerId, outputVolume);
      }
      const nowIn = new Set(call.participants.map((p) => p.userId));
      const people = queryClient.getQueryData<{ people: ChatPerson[] }>(callKeys.chat(conversationId))?.people ?? [];
      for (const p of before.participants) {
        if (p.userId !== user.id && !nowIn.has(p.userId)) {
          const name = people.find((x) => x._id === p.userId)?.username ?? "Someone";
          enqueueSnackbar(`${name} left the call`, { variant: "info" });
        }
      }
      // A voice channel's sound quality was changed while I'm in it.
      if (call.audioBitrate !== before.audioBitrate) {
        void session.current?.setBitrate("audio", call.audioBitrate).catch(() => undefined);
      }
      if (call.kind === "direct" && call.participants.length <= 1 && before.participants.length > 1) {
        enqueueSnackbar("The call ended", { variant: "info" });
        void leave(true);
        return;
      }
    }
    setActive((a) => (a ? { ...a, call } : a));
    void sync(call);
  });

  // Billing: a warning that the call will end for lack of gems, then the end of it.
  useRealtime("call:billing", ({ conversationId, message, ending }) => {
    if (conversationId !== conversation.current) return;
    enqueueSnackbar(message, { variant: ending ? "error" : "warning" });
    if (ending) void leave(true);
  });

  useRealtime("call:removed", ({ conversationId, message }) => {
    if (conversationId !== conversation.current) return;
    enqueueSnackbar(message, { variant: "warning" });
    void leave(true);
  });

  useRealtime("call:ring", (ring) => {
    if (!ring.ringing) {
      setIncoming((i) => (i?.conversationId === ring.conversationId ? null : i));
      return;
    }
    // Already in a call: let the person finish it. (A second ring shows once they have left.)
    if (conversation.current) return;
    setIncoming({
      conversationId: ring.conversationId,
      fromUserId: ring.fromUserId,
      fromName: ring.fromName,
      video: ring.video,
    });
  });

  const leave = useCallback(
    async (quiet = false) => {
      const id = conversation.current;
      if (!id) return;
      const pending = joinRequest.current;
      leaving.current = true;
      cleanup();
      if (!quiet) enqueueSnackbar("You left the call", { variant: "info" });
      try {
        await pending?.catch(() => undefined);
        await api.post(`/api/calls/${id}/leave`).catch(() => undefined);
      } finally {
        leaving.current = false;
      }
    },
    [cleanup, enqueueSnackbar],
  );

  const decline = useCallback(async () => {
    const id = incoming?.conversationId;
    setIncoming(null);
    if (id) await api.post(`/api/calls/${id}/decline`).catch(() => undefined);
  }, [incoming]);

  /** The background effect, loading it the first time. Rejects if the model can't load. */
  const loadEffect = useCallback(() => {
    if (!effect.current) {
      const loading = import("../utils/backgroundEffect").then(async ({ createBackgroundEffect }) => {
        const fx = await createBackgroundEffect(() => {
          if (effectReady.current !== fx) return;
          effectBroken.current = true;
          enqueueSnackbar("Your background stopped working, so your camera is sent as it is.", { variant: "warning" });
          refreshCameraRef.current();
        });
        // The call ended while it loaded.
        if (effect.current !== loading) {
          fx.close();
          throw new Error("closed");
        }
        effectReady.current = fx;
        return fx;
      });
      effect.current = loading;
      loading.catch(() => {
        if (effect.current === loading) effect.current = null;
      });
    }
    return effect.current;
  }, [enqueueSnackbar]);

  /** What goes behind me, for the background chosen; null to send the camera as it is. */
  const lookFor = useCallback(async (choice: CameraBackground): Promise<BackgroundLook | null> => {
    const amount = blurAmount(choice);
    if (amount !== null) return { kind: "blur", amount };
    if (isPreset(choice)) return { kind: "image", image: paintPreset(choice, palette.current) };
    if (choice === "image-own") {
      const picture = await loadOwnPicture();
      return picture ? { kind: "image", image: await createImageBitmap(picture) } : null;
    }
    return null;
  }, []);

  /**
   * The camera track to send for this camera: its own, or with the background chosen. If the background can't be done
   * (the model won't load) the camera's own is sent and the person is told: the call never breaks for it.
   */
  const cameraOut = useCallback(
    async (raw: MediaStreamTrack): Promise<MediaStreamTrack> => {
      const choice = backgroundRef.current;
      if (choice === "off" || effectBroken.current || backgroundSupport() === "unsupported") return raw;
      try {
        const look = await lookFor(choice);
        if (!look) return raw;
        const loading = loadEffect();
        const fx = await loading;
        if (effect.current !== loading || raw.readyState !== "live") return raw;
        return fx.attach(raw, look);
      } catch {
        if (!conversation.current) return raw;
        effectBroken.current = true;
        enqueueSnackbar("Couldn't change your background, so your camera is sent as it is.", { variant: "warning" });
        return raw;
      }
    },
    [enqueueSnackbar, loadEffect, lookFor],
  );

  /** Stop processing the camera once the processed track is no longer what is sent. */
  const releaseEffect = useCallback(() => {
    const fx = effectReady.current;
    if (fx?.output && fx.output !== sentVideo.current) fx.detach();
  }, []);

  /** Send the camera with the background chosen now (it changed, or stopped working). One change at a time. */
  const refreshCamera = useCallback(() => {
    const run = videoQueue.current.then(async () => {
      const raw = camera.current?.getVideoTracks()[0];
      const s = session.current;
      if (!raw || raw.readyState !== "live" || !s?.has("video") || !sentVideo.current) return;
      const out = await cameraOut(raw);
      if (camera.current?.getVideoTracks()[0] !== raw || session.current !== s) return;
      if (out !== sentVideo.current) {
        await s.replace("video", out);
        if (session.current !== s) return;
        sentVideo.current = out;
        setLocal((l) => ({ ...l, stream: new MediaStream([...(mic.current?.getTracks() ?? []), out]) }));
      }
      releaseEffect();
    });
    videoQueue.current = run.catch(() => undefined);
    return run;
  }, [cameraOut, releaseEffect]);
  refreshCameraRef.current = () => void refreshCamera();

  const setBackground = useCallback(
    (next: CameraBackground) => {
      backgroundRef.current = next;
      storeBackground(next);
      effectBroken.current = false;
      void refreshCamera();
    },
    [refreshCamera, storeBackground],
  );

  const connect = useCallback(
    async (id: string, video: boolean, ticket: symbol) => {
      // The background (if any) gets ready while the call is joined.
      const camRaw = camera.current?.getVideoTracks()[0];
      const camReady = camRaw?.readyState === "live" ? cameraOut(camRaw) : Promise.resolve(camRaw);
      const request = api.post<JoinedCall>(`/api/calls/${id}/join`, { video });
      joinRequest.current = request;
      const joined = await request.finally(() => {
        if (joinRequest.current === request) joinRequest.current = null;
      });
      if (attempt.current !== ticket) return;
      queryClient.setQueryData(callKeys.chat(id), { call: joined.call, people: joined.people });

      const s = new CallSession(id, joined.iceServers, {
        onRemoteTrack: (track, stream) => {
          if (session.current !== s) return;
          setRemote((all) => {
            const next = new Map(all);
            next.set(track.userId, { ...(next.get(track.userId) ?? {}), [track.kind]: stream });
            return next;
          });
        },
        onConnectionState: (state) => {
          if (session.current !== s) return;
          if (state === "connected") {
            if (lostTimer.current) clearTimeout(lostTimer.current);
            lostTimer.current = null;
            retries.current = 0;
            setActive((a) => (a ? { ...a, connection: "ok" } : a));
          } else if (state === "failed" || state === "disconnected") {
            setActive((a) => (a ? { ...a, connection: "lost" } : a));
            if (!lostTimer.current) {
              lostTimer.current = setTimeout(
                () => {
                  lostTimer.current = null;
                  rejoin.current?.();
                },
                state === "failed" ? 3000 : 8000,
              );
            }
          }
        },
      });
      session.current = s;

      const audio = (await onMicQueue(sendable))!;
      const cam = await camReady;
      const share = screen.current?.getVideoTracks()[0];
      const shareSound = screen.current?.getAudioTracks()[0];
      names.current.audio = newTrackName("audio");
      await s.publish("audio", audio, names.current.audio, joined.call.audioBitrate);
      if (cam?.readyState === "live" && session.current === s) {
        names.current.video = newTrackName("video");
        await s.publish("video", cam, names.current.video, CALL_VIDEO_QUALITIES[quality.current].bitrate);
        sentVideo.current = cam;
      }
      if (share?.readyState === "live" && session.current === s) {
        names.current.screen = newTrackName("screen");
        await s.publish("screen", share, names.current.screen);
      }
      if (share?.readyState === "live" && shareSound?.readyState === "live" && session.current === s) {
        names.current.screenAudio = newTrackName("screenAudio");
        await s.publish("screenAudio", shareSound, names.current.screenAudio);
      }
      if (session.current !== s) return;
      // The microphone may have been reopened, or its settings changed, while this was publishing.
      const sent = (await onMicQueue(sendable))!;
      if (sent !== audio) await s.replace("audio", sent);
      showSent(sent);
      const own = mic.current!.getAudioTracks()[0];
      if (session.current !== s) return;

      const camOn = cam?.readyState === "live";
      const sharing = share?.readyState === "live";
      if (!sharing && s.has("screen")) await s.replace("screen", null);
      if (!sharing && s.has("screenAudio")) await s.replace("screenAudio", null);
      if (session.current !== s) return;
      setCameraOn(camOn);
      setScreenOn(sharing);
      setLocal({
        stream: new MediaStream([own, ...(cam && camOn ? [cam] : [])]),
        screen: sharing ? screen.current : null,
      });
      await say(id, {
        tracks: { ...names.current },
        muted: !own.enabled,
        deafened: audioRef.current.deafened,
        cameraOn: camOn,
        screenOn: sharing,
      });
      if (session.current !== s) return;
      setActive((a) => a && { ...a, call: a.call ?? joined.call, connecting: false });
      void sync(queryClient.getQueryData<{ call: CallState | null }>(callKeys.chat(id))?.call ?? joined.call);
    },
    [cameraOut, onMicQueue, queryClient, say, sendable, showSent, sync],
  );

  const join = useCallback(
    async (id: string, video: boolean) => {
      if (conversation.current || leaving.current) {
        enqueueSnackbar("You're already in a call", { variant: "info" });
        return;
      }
      quality.current = preferredVideoQuality();
      setQuality(quality.current);
      const ticket = Symbol();
      attempt.current = ticket;
      conversation.current = id;
      setActive({ conversationId: id, call: null, connecting: true, connection: "ok" });
      setIncoming(null);
      setExpanded(true);
      try {
        const audio = await navigator.mediaDevices.getUserMedia({ audio: micConstraints(processingRef.current) });
        if (attempt.current !== ticket) {
          audio.getTracks().forEach((track) => track.stop());
          return;
        }
        mic.current = audio;
        if (video) {
          try {
            const picture = await navigator.mediaDevices.getUserMedia({
              video: callCameraConstraints(quality.current),
            });
            if (attempt.current !== ticket) {
              picture.getTracks().forEach((track) => track.stop());
              return;
            }
            camera.current = picture;
            // Start loading the background now, while the call is being joined.
            if (backgroundRef.current !== "off" && backgroundSupport() !== "unsupported")
              void loadEffect().catch(() => undefined);
          } catch (e) {
            if (attempt.current !== ticket) return;
            const why = mediaErrorText(e, "camera");
            enqueueSnackbar(`${why ?? "Couldn't use the camera."} Joining with sound only.`, { variant: "warning" });
          }
        }
        await connect(id, video, ticket);
      } catch (e) {
        if (attempt.current !== ticket) return;
        enqueueSnackbar(errorText(e, "Couldn't join the call", "microphone"), { variant: "error" });
        await leave(true);
      }
    },
    [connect, enqueueSnackbar, leave, loadEffect],
  );

  // Let short drops recover naturally. A fresh session reuses the tracks and keeps the user's mute and device choices.
  rejoin.current = () => {
    const id = conversation.current;
    const ticket = attempt.current;
    if (!id || !ticket) return;
    if (retries.current >= 3) {
      enqueueSnackbar("Couldn't reconnect to the call", { variant: "error" });
      void leave(true);
      return;
    }
    retries.current += 1;
    clearConnection();
    setActive((a) => a && { ...a, connecting: true });
    void connect(id, !!camera.current, ticket).catch(() => {
      if (attempt.current !== ticket) return;
      clearConnection();
      lostTimer.current = setTimeout(() => rejoin.current?.(), 3000);
    });
  };

  const setVideoQuality = useCallback(
    async (next: CallVideoQuality) => {
      const s = session.current;
      if (!s || quality.current === next) return;
      const previous = quality.current;
      const track = camera.current?.getVideoTracks()[0];
      try {
        await s.setBitrate("video", CALL_VIDEO_QUALITIES[next].bitrate);
        await track?.applyConstraints(callCameraConstraints(next));
        if (session.current !== s) return;
        quality.current = next;
        setQuality(next);
      } catch {
        if (session.current !== s) return;
        await s.setBitrate("video", CALL_VIDEO_QUALITIES[previous].bitrate).catch(() => undefined);
        enqueueSnackbar("Couldn't change the camera quality.", { variant: "error" });
      }
    },
    [enqueueSnackbar],
  );

  /**
   * Open the microphone afresh (another device, or other processing) and send that instead. The old one is closed first:
   * browsers keep the processing a device was first opened with for as long as it stays open.
   */
  const reopenMic = useCallback(
    (deviceId?: string) => {
      return onMicQueue(async () => {
        const ticket = attempt.current;
        const old = mic.current?.getAudioTracks()[0];
        if (!ticket || !old) return;
        const previous = old.getSettings().deviceId;
        old.stop();
        const open = (id?: string) =>
          navigator.mediaDevices.getUserMedia({ audio: micConstraints(processingRef.current, id) });
        let next: MediaStream;
        let failure: unknown;
        try {
          next = await open(deviceId ?? previous);
        } catch (e) {
          // Go back to the one that was working.
          failure = e;
          next = await open(previous);
        }
        // The call ended while the browser was opening it. (A reconnect keeps the same call, and picks this one up.)
        if (attempt.current !== ticket) {
          next.getTracks().forEach((t) => t.stop());
          return;
        }
        const track = next.getAudioTracks()[0];
        track.enabled = !audioRef.current.muted;
        mic.current = next;
        setLocal((l) => ({
          ...l,
          stream: new MediaStream([...next.getTracks(), ...(sentVideo.current ? [sentVideo.current] : [])]),
        }));
        const s = session.current;
        const sent = (await sendable())!;
        showSent(sent);
        await s?.replace("audio", sent).catch((e) => {
          // A connection replaced meanwhile sends the new microphone itself.
          if (session.current === s) throw e;
        });
        if (failure) throw failure;
      });
    },
    [onMicQueue, sendable, showSent],
  );

  /**
   * Send the microphone as its settings now say. Usually only the chain's settings move; needing a chain, or no longer
   * needing one, swaps the published track in place, without renegotiating.
   */
  const refreshMic = useCallback(() => {
    void onMicQueue(async () => {
      const s = session.current;
      if (!s?.has("audio")) return;
      const before = chain.current?.track ?? mic.current?.getAudioTracks()[0];
      const after = await sendable();
      showSent(after);
      if (after && after !== before && session.current === s) await s.replace("audio", after);
    }).catch(() => undefined);
  }, [onMicQueue, sendable, showSent]);

  const setInputVolume = useCallback(
    (volume: number) => {
      inputVolumeRef.current = volume;
      storeInputVolume(volume);
      refreshMic();
    },
    [refreshMic, storeInputVolume],
  );

  const setInputMode = useCallback(
    (mode: InputMode) => {
      inputModeRef.current = mode;
      storeInputMode(mode);
      refreshMic();
    },
    [refreshMic, storeInputMode],
  );

  const setSensitivity = useCallback(
    (percent: number) => {
      sensitivityRef.current = percent;
      storeSensitivity(percent);
      refreshMic();
    },
    [refreshMic, storeSensitivity],
  );

  const setNoiseFilter = useCallback(
    (on: boolean) => {
      noiseFilterRef.current = on;
      storeNoiseFilter(on);
      refreshMic();
    },
    [refreshMic, storeNoiseFilter],
  );

  /** Push to talk held or let go. Straight onto the chain, not the queue: it must not wait behind a microphone change. */
  const setTalking = useCallback(
    (on: boolean) => {
      if (talkingRef.current === on) return;
      talkingRef.current = on;
      setTalkingState(on);
      chain.current?.apply(chainOptions(), on);
    },
    [chainOptions],
  );

  // The push-to-talk key, while I'm in a call in that mode. Browsers pass keys only to the focused window, so leaving the
  // window (switching away, hiding the tab) counts as letting go of the key.
  const inCall = !!active;
  useEffect(() => {
    if (!inCall || inputMode !== "push") return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target instanceof HTMLElement ? e.target : null;
      const action = pttAction({ type: e.type, code: e.code, isComposing: e.isComposing, target }, pttKey);
      if (!action) return;
      // Here the key is push to talk: it doesn't also scroll the page or press a focused button.
      e.preventDefault();
      setTalking(action === "press");
    };
    const letGo = () => setTalking(false);
    const onHidden = () => {
      if (document.visibilityState === "hidden") letGo();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onKey);
    window.addEventListener("blur", letGo);
    document.addEventListener("visibilitychange", onHidden);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onKey);
      window.removeEventListener("blur", letGo);
      document.removeEventListener("visibilitychange", onHidden);
      letGo();
    };
  }, [inCall, inputMode, pttKey, setTalking]);

  const setProcessing = useCallback(
    (next: AudioProcessing) => {
      processingRef.current = next;
      storeProcessing(next);
      void reopenMic().catch((e) =>
        enqueueSnackbar(errorText(e, "Couldn't change the microphone", "microphone"), { variant: "error" }),
      );
    },
    [enqueueSnackbar, reopenMic, storeProcessing],
  );

  const switchDevice = useCallback(
    async (kind: "audio" | "video", deviceId: string) => {
      if (kind === "audio") {
        await reopenMic(deviceId).catch((e) =>
          enqueueSnackbar(errorText(e, "Couldn't switch to that device", "microphone"), { variant: "error" }),
        );
        return;
      }
      const s = session.current;
      if (!s || !camera.current) return;
      let next: MediaStream | undefined;
      try {
        next = await navigator.mediaDevices.getUserMedia({
          video: { ...callCameraConstraints(quality.current), deviceId: { exact: deviceId } },
        });
        if (session.current !== s || !camera.current) return;
        // With a background, the processed track stays the same and only what feeds it changes.
        const out = await cameraOut(next.getVideoTracks()[0]);
        if (session.current !== s || !camera.current) return;
        await s.replace("video", out);
        if (session.current !== s || !camera.current) return;
        camera.current.getTracks().forEach((t) => t.stop());
        camera.current = next;
        cameraDevice.current = deviceId;
        sentVideo.current = out;
        next = undefined;
        setLocal((l) => ({ ...l, stream: new MediaStream([...(mic.current?.getTracks() ?? []), out]) }));
      } catch (e) {
        if (session.current === s)
          enqueueSnackbar(errorText(e, "Couldn't switch to that device", "camera"), { variant: "error" });
      } finally {
        if (next) {
          next.getTracks().forEach((track) => track.stop());
          // Put the background back on the camera still in use.
          refreshCameraRef.current();
        }
      }
    },
    [cameraOut, enqueueSnackbar, reopenMic],
  );

  /** Set my microphone and hearing, and tell the others. */
  const applyAudio = useCallback(
    (next: MyAudio) => {
      const id = conversation.current;
      const track = mic.current?.getAudioTracks()[0];
      if (!id || !track) return;
      track.enabled = !next.muted;
      audioRef.current = next;
      setAudio(next);
      void say(id, { muted: next.muted, deafened: next.deafened });
    },
    [say],
  );
  const toggleMute = useCallback(() => applyAudio(afterMute(audioRef.current)), [applyAudio]);
  const toggleDeafen = useCallback(() => applyAudio(afterDeafen(audioRef.current)), [applyAudio]);

  const toggleCamera = useCallback(async () => {
    const id = conversation.current;
    const s = session.current;
    if (!id || !s || cameraBusy.current) return;
    const ticket = Symbol();
    cameraBusy.current = ticket;
    let next: MediaStream | undefined;
    try {
      if (camera.current) {
        camera.current.getTracks().forEach((track) => track.stop());
        camera.current = null;
        sentVideo.current = null;
        releaseEffect();
        setCameraOn(false);
        setLocal((l) => ({ ...l, stream: new MediaStream(mic.current?.getTracks() ?? []) }));
        await s.replace("video", null);
        if (session.current === s) await say(id, { cameraOn: false });
        return;
      }
      next = await navigator.mediaDevices.getUserMedia({
        video: { ...callCameraConstraints(quality.current), deviceId: cameraDevice.current },
      });
      if (session.current !== s) return;
      const track = await cameraOut(next.getVideoTracks()[0]);
      if (session.current !== s) return;
      if (s.has("video")) await s.replace("video", track);
      else {
        const name = newTrackName("video");
        await s.publish("video", track, name, CALL_VIDEO_QUALITIES[quality.current].bitrate);
        if (session.current === s) names.current.video = name;
      }
      if (session.current !== s) return;
      camera.current = next;
      sentVideo.current = track;
      next = undefined;
      setCameraOn(true);
      setLocal((l) => ({ ...l, stream: new MediaStream([...(mic.current?.getTracks() ?? []), track]) }));
      await say(id, { tracks: { ...names.current }, cameraOn: true });
    } catch (e) {
      if (session.current === s)
        enqueueSnackbar(errorText(e, "Couldn't use the camera", "camera"), { variant: "error" });
    } finally {
      if (cameraBusy.current === ticket) cameraBusy.current = null;
      next?.getTracks().forEach((track) => track.stop());
      releaseEffect();
    }
    // The background may have been changed while the camera was starting.
    void refreshCamera();
  }, [cameraOut, enqueueSnackbar, refreshCamera, releaseEffect, say]);

  const stopScreen = useCallback(
    async (source: MediaStream) => {
      if (screen.current !== source) return;
      source.getTracks().forEach((track) => track.stop());
      screen.current = null;
      setScreenOn(false);
      setLocal((l) => ({ ...l, screen: null }));
      const s = session.current;
      const id = conversation.current;
      if (!s || !id) return;
      await s.replace("screen", null).catch(() => undefined);
      if (s.has("screenAudio")) await s.replace("screenAudio", null).catch(() => undefined);
      if (session.current === s) await say(id, { screenOn: false });
    },
    [say],
  );

  const toggleScreen = useCallback(async () => {
    const id = conversation.current;
    const s = session.current;
    if (!id || !s || screenBusy.current) return;
    const ticket = Symbol();
    screenBusy.current = ticket;
    let next: MediaStream | undefined;
    try {
      if (screen.current) return await stopScreen(screen.current);
      // The browser's picker then offers to share the sound as well; the person can still untick it there.
      next = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: screenSound && canShareScreenSound() });
      if (session.current !== s) return;
      const track = next.getVideoTracks()[0];
      const sound = next.getAudioTracks()[0];
      if (s.has("screen")) await s.replace("screen", track);
      else {
        const name = newTrackName("screen");
        await s.publish("screen", track, name);
        if (session.current === s) names.current.screen = name;
      }
      // The sound goes on a track of its own. Once published it stays, silent while a share has no sound.
      if (session.current !== s) return;
      if (s.has("screenAudio")) await s.replace("screenAudio", sound ?? null);
      else if (sound) {
        const name = newTrackName("screenAudio");
        await s.publish("screenAudio", sound, name);
        if (session.current === s) names.current.screenAudio = name;
      }
      if (session.current !== s || track.readyState === "ended") return;
      const source = next;
      screen.current = source;
      next = undefined;
      track.addEventListener("ended", () => void stopScreen(source), { once: true });
      setScreenOn(true);
      setLocal((l) => ({ ...l, screen: source }));
      await say(id, { tracks: { ...names.current }, screenOn: true });
    } catch (e: any) {
      // Backing out of the browser's share picker is an ordinary cancellation.
      if (session.current === s && e?.name !== "NotAllowedError")
        enqueueSnackbar(errorText(e, "Couldn't share your screen"), { variant: "error" });
    } finally {
      if (screenBusy.current === ticket) screenBusy.current = null;
      next?.getTracks().forEach((track) => track.stop());
    }
  }, [enqueueSnackbar, say, screenSound, stopScreen]);

  // Signing out, or closing the tab, ends my part in the call (the server also drops me when my last tab closes).
  useEffect(() => {
    if (!isAuthenticated) cleanup();
  }, [isAuthenticated, cleanup]);
  useEffect(() => () => cleanup(), [cleanup]);

  const value = useMemo<CallContextType>(
    () => ({
      enabled: !!status.data,
      active,
      local,
      remote,
      muted,
      deafened,
      cameraOn,
      screenOn,
      speaking,
      videoQuality,
      setVideoQuality,
      incoming,
      expanded,
      setExpanded,
      join,
      leave,
      decline,
      toggleMute,
      toggleDeafen,
      toggleCamera,
      toggleScreen,
      switchDevice,
      speakerId,
      setSpeaker,
      processing,
      setProcessing,
      userAudio,
      setUserAudio,
      sounds,
      setSounds,
      inputVolume,
      setInputVolume,
      outputVolume,
      setOutputVolume,
      screenSound,
      setScreenSound,
      inputMode,
      setInputMode,
      sensitivity,
      setSensitivity,
      pttKey,
      setPttKey,
      talking,
      setTalking,
      micMonitor,
      noiseFilter,
      setNoiseFilter,
      background,
      setBackground,
      cameraId: local.stream ? camera.current?.getVideoTracks()[0]?.getSettings().deviceId : undefined,
    }),
    [
      status.data,
      active,
      local,
      remote,
      muted,
      deafened,
      cameraOn,
      screenOn,
      speaking,
      videoQuality,
      setVideoQuality,
      incoming,
      expanded,
      join,
      leave,
      decline,
      toggleMute,
      toggleDeafen,
      toggleCamera,
      toggleScreen,
      switchDevice,
      speakerId,
      setSpeaker,
      processing,
      setProcessing,
      userAudio,
      setUserAudio,
      sounds,
      setSounds,
      inputVolume,
      setInputVolume,
      outputVolume,
      setOutputVolume,
      screenSound,
      setScreenSound,
      inputMode,
      setInputMode,
      sensitivity,
      setSensitivity,
      pttKey,
      setPttKey,
      talking,
      setTalking,
      micMonitor,
      noiseFilter,
      setNoiseFilter,
      background,
      setBackground,
    ],
  );
  return <CallContext.Provider value={value}>{children}</CallContext.Provider>;
}

export const useCall = (): CallContextType => {
  const context = useContext(CallContext);
  if (!context) throw new Error("useCall must be used within a CallProvider");
  return context;
};

/** Re-exported so a screen can ask for the kinds of track by one name. */
export type { TrackKind };
