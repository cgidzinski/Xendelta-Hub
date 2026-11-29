// What happens to my microphone between the device and the call, kept apart from the browser so it can be tested: when
// the voice-activity gate lets sound through, and the order of the steps the sound goes through.

/** Voice activity sends my microphone while I talk louder than a line I choose; push to talk only while I hold a key. */
export type InputMode = "voice" | "push";

export const isInputMode = (v: unknown): v is InputMode => v === "voice" || v === "push";

/**
 * The voice-activity line, on the microphone meter's own 0-100 scale (see meterPercent), so the line drawn on the meter
 * is exactly where the gate opens. 0 sends all the time, and is the default: a microphone that worked before keeps
 * working, and people who want a quiet room drag the line up while watching the meter. A line under the speaking
 * ring's threshold (about 24) still sends anyone the others see as talking.
 */
export const DEFAULT_SENSITIVITY = 0;

export const isSensitivity = (v: unknown): v is number =>
  typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 100;

/** The peak (0 to 1) a meter percent stands for: meterPercent is the square root of the peak, so this squares it back. */
export const sensitivityToPeak = (percent: number) => (Math.min(100, Math.max(0, percent)) / 100) ** 2;

/**
 * How the gate opens and closes. It opens on the first loud moment and stays open through short pauses (`holdMs`) so the
 * ends of words aren't cut. It closes only once the sound falls below a lower line (`closeRatio` of the open line) for
 * that long, so a voice hovering around the line doesn't chatter. `lookaheadMs` delays the sound slightly so the gate is
 * already open when the first syllable arrives; `attackMs` and `releaseMs` fade it in and out without clicks.
 */
export const GATE = {
  holdMs: 300,
  closeRatio: 0.6,
  lookaheadMs: 10,
  attackMs: 3,
  releaseMs: 60,
} as const;

export interface GateState {
  open: boolean;
  /** How long (in seconds) the sound has stayed below the closing line while open. */
  quietFor: number;
}

/** The name the gate worklet registers (utils/micGateWorklet). */
export const MIC_GATE_PROCESSOR = "xensuite-mic-gate";

export const GATE_CLOSED: GateState = { open: false, quietFor: 0 };

/** The gate after `seconds` more sound whose loudest sample was `peak`, for an open line of `threshold` (0 to 1). */
export function gateStep(state: GateState, peak: number, threshold: number, seconds: number): GateState {
  if (threshold <= 0 || peak >= threshold) return { open: true, quietFor: 0 };
  if (!state.open) return state;
  if (peak >= threshold * GATE.closeRatio) return { open: true, quietFor: 0 };
  const quietFor = state.quietFor + seconds;
  return quietFor * 1000 >= GATE.holdMs ? GATE_CLOSED : { open: true, quietFor };
}

/** The share of the way a level moves towards its target each sample, to get most of the way there in `ms`. */
export const smoothing = (ms: number, sampleRate: number) => 1 - Math.exp(-1 / Math.max(1, (ms / 1000) * sampleRate));

/** The settings that shape the microphone chain. */
export interface MicChainOptions {
  /** The microphone volume (1 is as it is). */
  gain: number;
  /** The voice-activity line as a peak (0 to 1); 0 lets everything through. */
  threshold: number;
  pushToTalk: boolean;
  /** The stronger noise filter (RNNoise), on top of the browser's own noise suppression. */
  denoise: boolean;
}

/** The steps my microphone's sound goes through, in order. */
export type MicStage = "microphone" | "noiseFilter" | "volume" | "gate" | "pushToTalk" | "sent";

/**
 * Whether the microphone needs an audio graph at all. Without one its own track is sent untouched, which is what a
 * browser without Web Audio does too.
 */
export const needsChain = (o: MicChainOptions) => o.gain !== 1 || o.threshold > 0 || o.pushToTalk || o.denoise;

/**
 * The chain, in order. The noise filter comes first: it works best on the sound as the microphone heard it, and the gate
 * then hears the voice without the noise, so the line can sit lower. Volume comes before the gate, so the gate (and the
 * meter that shows its line) hears what the others would. The gate and the push-to-talk switch are always in it, so
 * changing mode or line never rebuilds the chain or the track the others receive: an open gate or an unheld switch costs
 * nothing. Turning the filter on or off builds a new chain, which is swapped in without renegotiating.
 */
export const micStages = (o: Pick<MicChainOptions, "denoise">): MicStage[] => [
  "microphone",
  ...(o.denoise ? (["noiseFilter"] as const) : []),
  "volume",
  "gate",
  "pushToTalk",
  "sent",
];

/** The noise filter only works on sound at this rate; a chain with it runs in an audio context at this rate. */
export const NOISE_FILTER_SAMPLE_RATE = 48000;

/**
 * The step the microphone meter reads: after the filter and the volume, before the gate, so it shows exactly the level
 * the gate compares with its line (and, with the filter on, how quiet the room is once filtered).
 */
export const METER_STAGE: MicStage = "volume";
