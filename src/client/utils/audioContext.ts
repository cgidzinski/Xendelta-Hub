let shared: AudioContext | null = null;

/** One audio context for a call's sound (browsers allow only a few). Undefined where the browser has none. */
export function callAudioContext(): AudioContext | undefined {
  const Ctx = window.AudioContext ?? (window as any).webkitAudioContext;
  if (!Ctx) return undefined;
  shared ??= new Ctx() as AudioContext;
  void shared.resume().catch(() => undefined);
  return shared;
}
