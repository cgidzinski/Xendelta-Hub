// My microphone on its way to the call: one audio graph, in the order micStages gives, with a track out of the end that
// is what the others receive. Its settings change live (volume, the gate's line, push to talk), so the call never has to
// renegotiate; only a new microphone, or turning the noise filter on or off, builds a new chain.
import gateWorkletUrl from "./micGateWorklet?worker&url";
// The noise filter's files are only fetched once someone turns it on (see noiseFilter).
import rnnoiseWorkletUrl from "@sapphi-red/web-noise-suppressor/rnnoiseWorklet.js?url";
import rnnoiseWasmUrl from "@sapphi-red/web-noise-suppressor/rnnoise.wasm?url";
import rnnoiseSimdWasmUrl from "@sapphi-red/web-noise-suppressor/rnnoise_simd.wasm?url";
import { callAudioContext } from "./audioContext";
import {
  METER_STAGE,
  MIC_GATE_PROCESSOR,
  micStages,
  NOISE_FILTER_SAMPLE_RATE,
  type MicChainOptions,
  type MicStage,
} from "./micProcessing";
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
  /** Whether the stronger noise filter is in it: false when it was asked for but this browser couldn't run it. */
  denoised: boolean;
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

// The noise filter needs 48 kHz. Where the call's own audio context runs at another rate (often 44.1 kHz), a chain with
// the filter runs in a context of its own at 48 kHz, which the browser resamples the microphone into.
let filterContext: AudioContext | null = null;

function contextAt48k(): AudioContext | undefined {
  const shared = callAudioContext();
  if (!shared || shared.sampleRate === NOISE_FILTER_SAMPLE_RATE) return shared;
  try {
    filterContext ??= new AudioContext({ sampleRate: NOISE_FILTER_SAMPLE_RATE });
  } catch {
    return undefined;
  }
  void filterContext.resume().catch(() => undefined);
  return filterContext;
}

/** Let go of the noise filter's audio context, when leaving a call. */
export function closeMicAudio() {
  const ctx = filterContext;
  filterContext = null;
  void ctx?.close().catch(() => undefined);
}

let rnnoiseWasm: Promise<ArrayBuffer> | null = null;

/** The RNNoise filter, loaded on first use: its code, its worklet and its WebAssembly (the faster SIMD one where it runs). */
async function noiseFilter(ctx: AudioContext) {
  const { loadRnnoise, RnnoiseWorkletNode } = await import("@sapphi-red/web-noise-suppressor");
  rnnoiseWasm ??= loadRnnoise({ url: rnnoiseWasmUrl, simdUrl: rnnoiseSimdWasmUrl }).catch((e) => {
    rnnoiseWasm = null;
    throw e;
  });
  const [wasmBinary] = await Promise.all([rnnoiseWasm, addWorklet(ctx, rnnoiseWorkletUrl)]);
  return new RnnoiseWorkletNode(ctx, { wasmBinary, maxChannels: 2 });
}

/** Undefined where the browser has no audio graph: the microphone is then sent as it is. */
export async function buildMicChain(
  raw: MediaStreamTrack,
  options: MicChainOptions,
  talking: boolean,
): Promise<MicChain | undefined> {
  let ctx = callAudioContext();
  if (!ctx) return undefined;

  // The filter, if asked for and this browser can run it. Otherwise the chain is built without it and says so.
  let filter: Awaited<ReturnType<typeof noiseFilter>> | undefined;
  let source: MediaStreamAudioSourceNode | undefined;
  const filterCtx = options.denoise ? contextAt48k() : undefined;
  if (filterCtx) {
    try {
      filter = await noiseFilter(filterCtx);
      // Some browsers (older Firefox) refuse a microphone at another rate than the context.
      source = filterCtx.createMediaStreamSource(new MediaStream([raw]));
      ctx = filterCtx;
    } catch {
      filter?.destroy();
      filter = undefined;
    }
  }

  let gate: AudioWorkletNode | undefined;
  try {
    await addWorklet(ctx, gateWorkletUrl);
    gate = new AudioWorkletNode(ctx, MIC_GATE_PROCESSOR);
  } catch {
    // An older browser without audio worklets: voice activity then sends all the time. Push to talk still works.
  }

  source ??= ctx.createMediaStreamSource(new MediaStream([raw]));
  const volume = ctx.createGain();
  const ptt = ctx.createGain();
  const out = ctx.createMediaStreamDestination();
  const meter = ctx.createMediaStreamDestination();
  const nodes: Partial<Record<MicStage, AudioNode>> = {
    microphone: source,
    noiseFilter: filter,
    volume,
    gate,
    pushToTalk: ptt,
    sent: out,
  };
  const chain = micStages({ denoise: !!filter })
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
    denoised: !!filter,
    apply,
    close: () => {
      for (const node of chain) node.disconnect();
      volume.disconnect();
      gate?.port.postMessage("stop");
      filter?.destroy();
      track.stop();
      meter.stream.getTracks().forEach((t) => t.stop());
    },
  };
}
