import { callAudioContext } from "./audioContext";

/** A microphone sent louder or quieter: its track goes through a gain node, and `track` is what comes out. */
export interface GainedMic {
  /** The microphone's own track (turning it off silences the output too). */
  raw: MediaStreamTrack;
  track: MediaStreamTrack;
  setGain: (gain: number) => void;
  close: () => void;
}

/** Undefined where the browser has no audio graph: the microphone is then sent as it is. */
export function gainedMic(raw: MediaStreamTrack, gain: number): GainedMic | undefined {
  const ctx = callAudioContext();
  if (!ctx) return undefined;
  const source = ctx.createMediaStreamSource(new MediaStream([raw]));
  const node = ctx.createGain();
  node.gain.value = gain;
  const out = ctx.createMediaStreamDestination();
  source.connect(node).connect(out);
  const track = out.stream.getAudioTracks()[0];
  return {
    raw,
    track,
    setGain: (next) => {
      node.gain.value = next;
    },
    close: () => {
      source.disconnect();
      node.disconnect();
      track.stop();
    },
  };
}
