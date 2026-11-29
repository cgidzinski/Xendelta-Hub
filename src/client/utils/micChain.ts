// My microphone on its way to the call: one audio graph, in the order micStages gives, with a track out of the end that
// is what the others receive. Its settings change live (volume, the gate's line, push to talk), so the call never has to
// renegotiate; only a new microphone builds a new chain.
import gateWorkletUrl from "./micGateWorklet?worker&url";
import { callAudioContext } from "./audioContext";
import { METER_STAGE, MIC_GATE_PROCESSOR, micStages, type MicChainOptions, type MicStage } from "./micProcessing";
import { PTT_FADE_IN_S, PTT_FADE_OUT_S, PTT_RELEASE_MS } from "./pushToTalk";

export interface MicChain {
  /** The microphone's own track (turning it off, to mute, silences everything after it). */
  raw: MediaStreamTrack;
  /** What the others receive. */
  track: MediaStreamTrack;
  /** The sound the meter shows: after the volume, before the gate. */
  monitor: MediaStream;
  /** Whether the voice-activity gate could be loaded (without it, voice activity sends all the time). */
  gated: boolean;
  apply: (options: MicChainOptions, talking: boolean) => void;
  close: () => void;
}

const loaded = new WeakMap<BaseAudioContext, Map<string, Promise<void>>>();

/** Add a worklet module to a context once. A failed load is forgotten, so a later chain can try again. */
export function addWorklet(ctx: BaseAudioContext, url: string): Promise<void> {
  let modules = loaded.get(ctx);
  if (!modules) loaded.set(ctx, (modules = new Map()));
  let load = modules.get(url);
  if (!load) {
    load = ctx.audioWorklet.addModule(url);
    modules.set(url, load);
    load.catch(() => modules.delete(url));
  }
  return load;
}

/** Undefined where the browser has no audio graph: the microphone is then sent as it is. */
export async function buildMicChain(
  raw: MediaStreamTrack,
  options: MicChainOptions,
  talking: boolean,
): Promise<MicChain | undefined> {
  const ctx = callAudioContext();
  if (!ctx) return undefined;

  let gate: AudioWorkletNode | undefined;
  try {
    await addWorklet(ctx, gateWorkletUrl);
    gate = new AudioWorkletNode(ctx, MIC_GATE_PROCESSOR);
  } catch {
    // An older browser without audio worklets: voice activity then sends all the time. Push to talk still works.
  }

  const source = ctx.createMediaStreamSource(new MediaStream([raw]));
  const volume = ctx.createGain();
  const ptt = ctx.createGain();
  const out = ctx.createMediaStreamDestination();
  const meter = ctx.createMediaStreamDestination();
  const nodes: Partial<Record<MicStage, AudioNode>> = { microphone: source, volume, gate, pushToTalk: ptt, sent: out };
  const chain = micStages()
    .map((stage) => nodes[stage])
    .filter((n): n is AudioNode => !!n);
  for (let i = 1; i < chain.length; i++) chain[i - 1].connect(chain[i]);
  nodes[METER_STAGE]!.connect(meter);

  let wasTalking = !options.pushToTalk || talking;
  ptt.gain.value = wasTalking ? 1 : 0;
  const apply = (o: MicChainOptions, nowTalking: boolean) => {
    volume.gain.value = o.gain;
    gate?.parameters.get("threshold")?.setValueAtTime(o.pushToTalk ? 0 : o.threshold, ctx.currentTime);
    const on = !o.pushToTalk || nowTalking;
    if (on === wasTalking) return;
    wasTalking = on;
    const now = ctx.currentTime;
    // Start from wherever a fade had got to, rather than jumping back to where it began.
    const from = ptt.gain.value;
    ptt.gain.cancelScheduledValues(now);
    ptt.gain.setValueAtTime(from, now);
    // Let go: stay on a moment so the last word isn't cut, then fade out. Pressed: fade in at once.
    if (on) ptt.gain.setTargetAtTime(1, now, PTT_FADE_IN_S);
    else ptt.gain.setTargetAtTime(0, now + PTT_RELEASE_MS / 1000, PTT_FADE_OUT_S);
  };
  apply(options, talking);

  const track = out.stream.getAudioTracks()[0];
  return {
    raw,
    track,
    monitor: meter.stream,
    gated: !!gate,
    apply,
    close: () => {
      for (const node of chain) node.disconnect();
      volume.disconnect();
      gate?.port.postMessage("stop");
      track.stop();
      meter.stream.getTracks().forEach((t) => t.stop());
    },
  };
}
