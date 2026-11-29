import { callAudioContext } from "./audioContext";

/** Two short notes, rising for someone arriving and falling for someone going. Made in the browser: no sound files. */
const NOTES = { join: [520, 780], leave: [780, 520] } as const;

/**
 * Play one through the chosen speaker (where the browser lets a sound be routed; elsewhere, the default one), at the
 * call's volume (1 is normal).
 */
export async function playCallSound(kind: keyof typeof NOTES, speakerId: string, volume = 1): Promise<void> {
  const ctx = callAudioContext() as (AudioContext & { setSinkId?: (id: string) => Promise<void> }) | undefined;
  if (!ctx || volume <= 0) return;
  await ctx.setSinkId?.(speakerId).catch(() => undefined);
  NOTES[kind].forEach((hz, i) => {
    const at = ctx.currentTime + i * 0.11;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = hz;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(0.1 * volume, at + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.1);
    osc.connect(gain).connect(ctx.destination);
    osc.start(at);
    osc.stop(at + 0.12);
  });
}
