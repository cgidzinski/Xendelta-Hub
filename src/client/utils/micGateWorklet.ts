// The voice-activity gate, run on the audio thread (an AudioWorklet) so it reacts within a few milliseconds even when the
// tab is in the background and its timers are slowed. Loaded with `?worker&url` by utils/micChain, which bundles it with
// the pure gate logic it imports.
import { GATE, GATE_CLOSED, gateStep, MIC_GATE_PROCESSOR, smoothing, type GateState } from "./micProcessing";

// The audio worklet's own globals, which the DOM types don't describe.
declare const sampleRate: number;
declare function registerProcessor(name: string, processor: unknown): void;
declare class AudioWorkletProcessor {
  readonly port: MessagePort;
}

class MicGateProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    // The open line as a peak (0 to 1); 0 lets everything through.
    return [{ name: "threshold", defaultValue: 0, minValue: 0, maxValue: 1, automationRate: "k-rate" }];
  }

  private state: GateState = GATE_CLOSED;
  private gain = 0;
  private stopped = false;
  private readonly delay = Math.max(1, Math.round((GATE.lookaheadMs / 1000) * sampleRate));
  private readonly buffers: Float32Array[] = [];
  private position = 0;
  private readonly attack = smoothing(GATE.attackMs, sampleRate);
  private readonly release = smoothing(GATE.releaseMs, sampleRate);

  constructor() {
    super();
    this.port.onmessage = (e: MessageEvent) => {
      if (e.data === "stop") this.stopped = true;
    };
  }

  process(inputs: Float32Array[][], outputs: Float32Array[][], parameters: Record<string, Float32Array>) {
    const input = inputs[0] ?? [];
    const output = outputs[0] ?? [];
    const frames = output[0]?.length ?? 128;
    let peak = 0;
    for (const channel of input) for (const v of channel) peak = Math.max(peak, Math.abs(v));
    this.state = gateStep(this.state, peak, parameters.threshold?.[0] ?? 0, frames / sampleRate);
    const target = this.state.open ? 1 : 0;
    const rate = target > this.gain ? this.attack : this.release;
    for (let c = 0; c < output.length; c++) this.buffers[c] ??= new Float32Array(this.delay);
    for (let i = 0; i < frames; i++) {
      this.gain += (target - this.gain) * rate;
      for (let c = 0; c < output.length; c++) {
        const buffer = this.buffers[c];
        const delayed = buffer[this.position];
        buffer[this.position] = (input[c] ?? input[0])?.[i] ?? 0;
        output[c][i] = delayed * this.gain;
      }
      this.position = (this.position + 1) % this.delay;
    }
    return !this.stopped;
  }
}

registerProcessor(MIC_GATE_PROCESSOR, MicGateProcessor);
