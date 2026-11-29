import { useEffect, useState } from "react";
import { callAudioContext } from "../../utils/audioContext";
import { audioMeter } from "../../utils/audioLevel";

/** How loud a stream is right now (its peak, 0 to 1), read several times a second while `on`. 0 without a stream. */
export function useAudioLevel(stream: MediaStream | null | undefined, on: boolean): number {
  const [level, setLevel] = useState(0);
  const track = stream?.getAudioTracks()[0];

  useEffect(() => {
    const ctx = on && track ? callAudioContext() : undefined;
    if (!ctx || !track) return;
    const meter = audioMeter(ctx, new MediaStream([track]));
    let frame = 0;
    let last = 0;
    const read = (now: number) => {
      // About 20 times a second is smooth enough for a meter and spares the renders.
      if (now - last > 50) {
        last = now;
        setLevel(meter.peak());
      }
      frame = requestAnimationFrame(read);
    };
    frame = requestAnimationFrame(read);
    return () => {
      cancelAnimationFrame(frame);
      meter.disconnect();
    };
  }, [on, track]);

  return on && track ? level : 0;
}
