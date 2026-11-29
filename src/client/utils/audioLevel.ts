// How loud a stream is, read from an analyser node. Shared by the "who is talking" rings and the microphone test.

/** The loudest sample in a buffer of time-domain bytes (128 is silence), from 0 to 1. */
export function peakOf(buffer: Uint8Array): number {
  let peak = 0;
  for (const v of buffer) peak = Math.max(peak, Math.abs(v - 128) / 128);
  return peak;
}

/** Quieter than this is not talking. */
export const SPEAKING_PEAK = 0.06;

/**
 * How full a level meter is for a peak, from 0 to 100. Speech mostly peaks well below 1, so the scale is stretched (a
 * square root) to make ordinary talking fill most of it; `gain` is the microphone volume the sound is sent at.
 */
export const meterPercent = (peak: number, gain = 1) =>
  Math.round(Math.min(1, Math.sqrt(Math.max(0, peak * gain))) * 100);

/** An analyser on a stream, and a way to read its current peak. `disconnect` lets the stream go. */
export function audioMeter(ctx: AudioContext, stream: MediaStream) {
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 256;
  const source = ctx.createMediaStreamSource(stream);
  source.connect(analyser);
  const buffer = new Uint8Array(analyser.fftSize);
  return {
    peak: () => {
      analyser.getByteTimeDomainData(buffer);
      return peakOf(buffer);
    },
    disconnect: () => source.disconnect(),
  };
}
