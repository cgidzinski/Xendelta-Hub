import { useEffect, useRef } from "react";
import { useCall } from "../../contexts/CallContext";
import { canChooseSpeaker } from "../../utils/callMedia";

/** Plays everyone else's sound. Hidden: the pictures are drawn by the tiles, which stay muted so nothing plays twice. */
export default function RemoteAudio() {
  const { remote, speakerId, deafened } = useCall();
  return (
    <>
      {[...remote.entries()].map(([userId, streams]) =>
        streams.audio ? (
          <AudioElement key={userId} stream={streams.audio} speakerId={speakerId} silent={deafened} />
        ) : null,
      )}
    </>
  );
}

function AudioElement({ stream, speakerId, silent }: { stream: MediaStream; speakerId: string; silent: boolean }) {
  const audio = useRef<HTMLAudioElement>(null);
  useEffect(() => {
    if (audio.current && audio.current.srcObject !== stream) audio.current.srcObject = stream;
  }, [stream]);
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
