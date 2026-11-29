import { useEffect, useRef } from "react";
import { useCall } from "../../contexts/CallContext";
import { callAudioContext } from "../../utils/audioContext";
import { AS_SENT, canChooseSpeaker, heardVolume } from "../../utils/callMedia";

/**
 * Plays everyone else's sound, and the sound of a screen they share. Hidden: the pictures are drawn by the tiles, which
 * stay muted so nothing plays twice.
 */
export default function RemoteAudio() {
  const { remote, speakerId, deafened, userAudio, outputVolume } = useCall();
  return (
    <>
      {[...remote.entries()].flatMap(([userId, streams]) => {
        const mine = userAudio[userId] ?? AS_SENT;
        return (["audio", "screenAudio"] as const).map((kind) => {
          const stream = streams[kind];
          return stream ? (
            <AudioElement
              key={`${userId}/${kind}`}
              stream={stream}
              speakerId={speakerId}
              volume={heardVolume(mine, outputVolume)}
              silent={deafened || mine.muted}
            />
          ) : null;
        });
      })}
    </>
  );
}

interface Props {
  stream: MediaStream;
  speakerId: string;
  volume: number;
  silent: boolean;
}

function AudioElement({ stream, speakerId, volume, silent }: Props) {
  const audio = useRef<HTMLAudioElement>(null);
  const gain = useRef<GainNode | null>(null);
  // At normal volume the stream plays as it is. Otherwise it goes through a gain node: an element can't go above 100%,
  // and iOS ignores its volume altogether.
  const adjusted = volume !== 1;

  useEffect(() => {
    const el = audio.current;
    if (!el) return;
    const ctx = adjusted ? callAudioContext() : undefined;
    if (!ctx) {
      el.srcObject = stream;
      return;
    }
    const source = ctx.createMediaStreamSource(stream);
    const node = ctx.createGain();
    const out = ctx.createMediaStreamDestination();
    source.connect(node).connect(out);
    gain.current = node;
    // Chrome only feeds a remote stream to the audio graph while some media element is playing it.
    const feed = new Audio();
    feed.muted = true;
    feed.srcObject = stream;
    void feed.play().catch(() => undefined);
    el.srcObject = out.stream;
    void el.play().catch(() => undefined);
    return () => {
      gain.current = null;
      source.disconnect();
      node.disconnect();
      feed.srcObject = null;
    };
  }, [stream, adjusted]);

  // After the effect above, so a new gain node gets the volume too.
  useEffect(() => {
    if (gain.current) gain.current.gain.value = volume;
  }, [stream, adjusted, volume]);

  useEffect(() => {
    const el = audio.current;
    if (!el || !canChooseSpeaker()) return;
    // A remembered speaker may have been unplugged: fall back to the system's default.
    void el.setSinkId(speakerId).catch(() => el.setSinkId("").catch(() => undefined));
  }, [speakerId]);

  useEffect(() => {
    if (audio.current) audio.current.muted = silent;
  }, [silent]);

  return <audio ref={audio} autoPlay />;
}
