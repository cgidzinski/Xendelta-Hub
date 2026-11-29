import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useSnackbar } from "notistack";
import type { CallState, JoinedCall } from "@shared/calls";
import type { ChatPerson } from "@shared/chat";
import { api } from "../config/api";
import { useAuth } from "./AuthContext";
import { useRealtime } from "../hooks/useRealtime";
import { useLocalStorageState } from "../hooks/useLocalStorageState";
import { callKeys } from "../hooks/calls/keys";
import { CallSession } from "../utils/callSession";
import {
  afterDeafen,
  afterMute,
  DEFAULT_PROCESSING,
  isProcessing,
  isUserAudioMap,
  LISTENING,
  micConstraints,
  newTrackName,
  staleTracks,
  tracksToPull,
  whoMoved,
  withUserAudio,
  type AudioProcessing,
  type MyAudio,
  type TrackKind,
  type UserAudio,
  type UserAudioMap,
} from "../utils/callMedia";
import { mediaErrorText, type MediaWanted } from "../utils/mediaErrors";
import { playCallSound } from "../utils/callSounds";

export interface RemoteStreams {
  audio?: MediaStream;
  video?: MediaStream;
  screen?: MediaStream;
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
  // The latest value, for steps that finish after a wait (switching a device, rejoining).
  const audioRef = useRef(audio);
  const [cameraOn, setCameraOn] = useState(false);
  const [screenOn, setScreenOn] = useState(false);
  const [incoming, setIncoming] = useState<IncomingCall | null>(null);
  const [expanded, setExpanded] = useState(true);

  const [speakerId, setSpeaker] = useLocalStorageState("call.speaker", "", isString);
  const [processing, storeProcessing] = useLocalStorageState("call.processing", DEFAULT_PROCESSING, isProcessing);
  const processingRef = useRef(processing);
  const [sounds, setSounds] = useLocalStorageState("call.sounds", true, isBoolean);
  const [userAudio, storeUserAudio] = useLocalStorageState("call.users", NOBODY_CHANGED, isUserAudioMap);
  const setUserAudio = useCallback(
    (userId: string, change: Partial<UserAudio>) => storeUserAudio(withUserAudio(userAudio, userId, change)),
    [storeUserAudio, userAudio],
  );
  // Microphone changes run one at a time: two at once would leave one of them open.
  const micQueue = useRef<Promise<unknown>>(Promise.resolve());

  const activeRef = useRef(active);
  activeRef.current = active;
  const session = useRef<CallSession | null>(null);
  const lostTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const retries = useRef(0);
  const rejoin = useRef<(() => void) | null>(null);
  const conversation = useRef<string | null>(null);
  const names = useRef<{ audio?: string; video?: string; screen?: string }>({});
  const pulled = useRef(new Set<string>());
  const mic = useRef<MediaStream | null>(null);
  const camera = useRef<MediaStream | null>(null);
  const screen = useRef<MediaStream | null>(null);

  const say = useCallback(
    (conversationId: string, change: Record<string, unknown>) =>
      api.put(`/api/calls/${conversationId}/state`, change).catch(() => undefined),
    [],
  );

  /** Let go of everything: the connection, the devices, the streams. */
  const cleanup = useCallback(() => {
    if (lostTimer.current) clearTimeout(lostTimer.current);
    lostTimer.current = null;
    session.current?.close();
    session.current = null;
    for (const s of [mic, camera, screen]) {
      s.current?.getTracks().forEach((t) => t.stop());
      s.current = null;
    }
    conversation.current = null;
    names.current = {};
    pulled.current = new Set();
    setRemote(new Map());
    setLocal({ stream: null, screen: null });
    audioRef.current = LISTENING;
    setAudio(LISTENING);
    setCameraOn(false);
    setScreenOn(false);
    setActive(null);
  }, []);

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
        wanted.forEach((t) => pulled.current.delete(t.key));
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
        if (moved.left) void playCallSound("leave", speakerId);
        else if (moved.joined) void playCallSound("join", speakerId);
      }
      const nowIn = new Set(call.participants.map((p) => p.userId));
      const people = queryClient.getQueryData<{ people: ChatPerson[] }>(callKeys.chat(conversationId))?.people ?? [];
      for (const p of before.participants) {
        if (p.userId !== user.id && !nowIn.has(p.userId)) {
          const name = people.find((x) => x._id === p.userId)?.username ?? "Someone";
          enqueueSnackbar(`${name} left the call`, { variant: "info" });
        }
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

  const join = useCallback(
    async (conversationId: string, video: boolean) => {
      if (conversation.current) {
        enqueueSnackbar("You're already in a call", { variant: "info" });
        return;
      }
      conversation.current = conversationId;
      setActive({ conversationId, call: null, connecting: true, connection: "ok" });
      setIncoming(null);
      setExpanded(true);
      try {
        // The microphone first (and the camera for a video call): a refusal stops here, before anyone is told.
        mic.current = await navigator.mediaDevices.getUserMedia({ audio: micConstraints(processingRef.current) });
        if (video) {
          try {
            camera.current = await navigator.mediaDevices.getUserMedia({
              video: { width: { ideal: 1280 }, height: { ideal: 720 } },
            });
          } catch (e) {
            const why = mediaErrorText(e, "camera");
            enqueueSnackbar(`${why ?? "Couldn't use the camera."} Joining with sound only.`, { variant: "warning" });
          }
        }
        const joined = await api.post<JoinedCall>(`/api/calls/${conversationId}/join`, { video });
        queryClient.setQueryData(callKeys.chat(conversationId), { call: joined.call, people: joined.people });
        const s = new CallSession(conversationId, joined.iceServers, {
          onRemoteTrack: (track, stream) =>
            setRemote((all) => {
              const next = new Map(all);
              next.set(track.userId, { ...(next.get(track.userId) ?? {}), [track.kind]: stream });
              return next;
            }),
          onConnectionState: (state) => {
            if (state === "connected") {
              if (lostTimer.current) clearTimeout(lostTimer.current);
              lostTimer.current = null;
              retries.current = 0;
              setActive((a) => (a ? { ...a, connection: "ok" } : a));
            }
            if (state === "failed" || state === "disconnected") {
              setActive((a) => (a ? { ...a, connection: "lost" } : a));
              // A short drop mends itself. If it doesn't, join the call again with a fresh connection (a few tries).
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

        names.current.audio = newTrackName("audio");
        await s.publish("audio", mic.current.getAudioTracks()[0], names.current.audio);
        const cam = camera.current?.getVideoTracks()[0];
        if (cam) {
          names.current.video = newTrackName("video");
          await s.publish("video", cam, names.current.video);
        }
        setLocal({
          stream: new MediaStream([...(mic.current?.getTracks() ?? []), ...(camera.current?.getTracks() ?? [])]),
          screen: null,
        });
        setCameraOn(!!cam);
        setActive({ conversationId, call: joined.call, connecting: false, connection: "ok" });
        // Announce what I publish: others pull it when they see this.
        await say(conversationId, { tracks: { ...names.current }, muted: false, cameraOn: !!cam });
        void sync(joined.call);
      } catch (e) {
        enqueueSnackbar(errorText(e, "Couldn't join the call", "microphone"), { variant: "error" });
        // If the server already has me in it, take me out.
        void api.post(`/api/calls/${conversationId}/leave`).catch(() => undefined);
        cleanup();
      }
    },
    [cleanup, enqueueSnackbar, say, sync],
  );

  const leave = useCallback(
    async (quiet = false) => {
      const id = conversation.current;
      if (id && !quiet) enqueueSnackbar("You left the call", { variant: "info" });
      cleanup();
      if (id) await api.post(`/api/calls/${id}/leave`).catch(() => undefined);
    },
    [cleanup, enqueueSnackbar],
  );

  const decline = useCallback(async () => {
    const id = incoming?.conversationId;
    setIncoming(null);
    if (id) await api.post(`/api/calls/${id}/decline`).catch(() => undefined);
  }, [incoming]);

  // The connection dropped and did not come back: start over in the same call, keeping mute and camera as they were.
  rejoin.current = () => {
    const id = conversation.current;
    if (!id) return;
    if (retries.current >= 3) {
      enqueueSnackbar("Couldn't reconnect to the call", { variant: "error" });
      void leave(true);
      return;
    }
    retries.current += 1;
    const was = audioRef.current;
    const video = cameraOn;
    const tries = retries.current;
    enqueueSnackbar("Reconnecting to the call…", { variant: "warning" });
    cleanup();
    void join(id, video).then(() => {
      retries.current = tries;
      applyAudio(was);
    });
  };

  /**
   * Open the microphone afresh (another device, or other processing) and send that instead. The old one is closed first:
   * browsers keep the processing a device was first opened with for as long as it stays open.
   */
  const reopenMic = useCallback((deviceId?: string) => {
    const run = micQueue.current.then(async () => {
      const s = session.current;
      const old = mic.current?.getAudioTracks()[0];
      if (!s || !old) return;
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
      // The call ended (or restarted) while the browser was opening it.
      if (session.current !== s) {
        next.getTracks().forEach((t) => t.stop());
        return;
      }
      const track = next.getAudioTracks()[0];
      track.enabled = !audioRef.current.muted;
      await s.replace("audio", track);
      mic.current = next;
      setLocal((l) => ({
        ...l,
        stream: new MediaStream([...next.getTracks(), ...(camera.current?.getTracks() ?? [])]),
      }));
      if (failure) throw failure;
    });
    micQueue.current = run.catch(() => undefined);
    return run;
  }, []);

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
      const id = conversation.current;
      const s = session.current;
      if (!id || !s) return;
      try {
        if (kind === "audio") await reopenMic(deviceId);
        else {
          // The camera may be off: remember the choice by turning it on with the new device.
          const next = await navigator.mediaDevices.getUserMedia({ video: { deviceId: { exact: deviceId } } });
          const track = next.getVideoTracks()[0];
          if (!cameraOn) {
            next.getTracks().forEach((t) => t.stop());
            return;
          }
          await s.replace("video", track);
          camera.current?.getTracks().forEach((t) => t.stop());
          camera.current = next;
        }
        setLocal((l) => ({
          ...l,
          stream: new MediaStream([...(mic.current?.getTracks() ?? []), ...(camera.current?.getTracks() ?? [])]),
        }));
      } catch (e) {
        enqueueSnackbar(errorText(e, "Couldn't switch to that device", kind === "audio" ? "microphone" : "camera"), {
          variant: "error",
        });
      }
    },
    [cameraOn, enqueueSnackbar, reopenMic],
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
    if (!id || !s) return;
    try {
      if (cameraOn) {
        // Turn it off: stop the camera (the light goes out) and send nothing.
        camera.current?.getTracks().forEach((t) => t.stop());
        camera.current = null;
        await s.replace("video", null);
        setCameraOn(false);
        setLocal((l) => ({ ...l, stream: new MediaStream(mic.current?.getTracks() ?? []) }));
        await say(id, { cameraOn: false });
        return;
      }
      camera.current = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 } },
      });
      const track = camera.current.getVideoTracks()[0];
      if (s.has("video")) await s.replace("video", track);
      else {
        names.current.video = newTrackName("video");
        await s.publish("video", track, names.current.video);
      }
      setCameraOn(true);
      setLocal((l) => ({ ...l, stream: new MediaStream([...(mic.current?.getTracks() ?? []), track]) }));
      await say(id, { tracks: { ...names.current }, cameraOn: true });
    } catch (e) {
      enqueueSnackbar(errorText(e, "Couldn't use the camera", "camera"), { variant: "error" });
    }
  }, [cameraOn, enqueueSnackbar, say]);

  const toggleScreen = useCallback(async () => {
    const id = conversation.current;
    const s = session.current;
    if (!id || !s) return;
    const stop = async () => {
      screen.current?.getTracks().forEach((t) => t.stop());
      screen.current = null;
      await s.replace("screen", null);
      setScreenOn(false);
      setLocal((l) => ({ ...l, screen: null }));
      await say(id, { screenOn: false });
    };
    try {
      if (screenOn) return await stop();
      screen.current = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      const track = screen.current.getVideoTracks()[0];
      // The browser's own "Stop sharing" button ends the track.
      track.addEventListener("ended", () => void stop());
      if (s.has("screen")) await s.replace("screen", track);
      else {
        names.current.screen = newTrackName("screen");
        await s.publish("screen", track, names.current.screen);
      }
      setScreenOn(true);
      setLocal((l) => ({ ...l, screen: screen.current }));
      await say(id, { tracks: { ...names.current }, screenOn: true });
    } catch (e: any) {
      // Backing out of the picker isn't an error.
      if (e?.name !== "NotAllowedError")
        enqueueSnackbar(errorText(e, "Couldn't share your screen"), { variant: "error" });
    }
  }, [enqueueSnackbar, say, screenOn]);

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
