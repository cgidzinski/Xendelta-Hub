import { useEffect, useState } from "react";
import { IconButton, ListItemText, ListSubheader, Menu, MenuItem, Switch, Tooltip } from "@mui/material";
import SettingsIcon from "@mui/icons-material/Settings";
import {
  CALL_VIDEO_QUALITIES,
  canChooseSpeaker,
  type AudioProcessing,
  type CallVideoQuality,
} from "../../utils/callMedia";
import { useCall } from "../../contexts/CallContext";

const PROCESSING: Array<[keyof AudioProcessing, string]> = [
  ["noiseSuppression", "Noise suppression"],
  ["echoCancellation", "Echo cancellation"],
  ["autoGainControl", "Automatic volume"],
];

/** A settings button for the call: pick which microphone, speaker and camera to use. Names appear once the browser has allowed them. */
export default function DeviceMenu() {
  const { switchDevice, cameraOn, local, videoQuality, setVideoQuality } = useCall();
  const { speakerId, setSpeaker, processing, setProcessing, sounds, setSounds } = useCall();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const chosen = {
    audio: local.stream?.getAudioTracks()[0]?.getSettings().deviceId,
    video: local.stream?.getVideoTracks()[0]?.getSettings().deviceId,
  };

  useEffect(() => {
    if (!anchor) return;
    void navigator.mediaDevices
      .enumerateDevices()
      .then(setDevices)
      .catch(() => setDevices([]));
  }, [anchor]);

  const mics = devices.filter((d) => d.kind === "audioinput");
  const speakers = devices.filter((d) => d.kind === "audiooutput");
  const cameras = devices.filter((d) => d.kind === "videoinput");
  const pick = (kind: "audio" | "video", id: string) => {
    setAnchor(null);
    void switchDevice(kind, id);
  };

  return (
    <>
      <Tooltip title="Call settings">
        <IconButton onClick={(e) => setAnchor(e.currentTarget)} aria-label="Call settings" aria-haspopup="menu">
          <SettingsIcon />
        </IconButton>
      </Tooltip>
      <Menu
        open={!!anchor}
        anchorEl={anchor}
        onClose={() => setAnchor(null)}
        slotProps={{ list: { "aria-label": "Call settings" } }}
      >
        <ListSubheader>Microphone</ListSubheader>
        {mics.length === 0 && <MenuItem disabled>No microphones found</MenuItem>}
        {mics.map((d, i) => (
          <MenuItem
            key={d.deviceId || i}
            selected={chosen.audio === d.deviceId}
            onClick={() => pick("audio", d.deviceId)}
          >
            {d.label || `Microphone ${i + 1}`}
          </MenuItem>
        ))}
        <ListSubheader>Microphone sound</ListSubheader>
        {PROCESSING.map(([key, label]) => (
          <MenuItem
            key={key}
            role="menuitemcheckbox"
            aria-checked={processing[key]}
            onClick={() => setProcessing({ ...processing, [key]: !processing[key] })}
          >
            <ListItemText>{label}</ListItemText>
            {/* The row is the control; the switch only shows its state. */}
            <Switch edge="end" size="small" checked={processing[key]} tabIndex={-1} aria-hidden sx={{ ml: 2 }} />
          </MenuItem>
        ))}
        <MenuItem role="menuitemcheckbox" aria-checked={sounds} onClick={() => setSounds(!sounds)}>
          <ListItemText>Join and leave sounds</ListItemText>
          <Switch edge="end" size="small" checked={sounds} tabIndex={-1} aria-hidden sx={{ ml: 2 }} />
        </MenuItem>
        {/* A flat list: MUI's menu can't take a fragment, so the two parts are separate conditions. */}
        {canChooseSpeaker() && <ListSubheader>Speaker</ListSubheader>}
        {canChooseSpeaker() && speakers.length === 0 && <MenuItem disabled>No speakers to choose from</MenuItem>}
        {canChooseSpeaker() &&
          speakers.map((d, i) => (
            <MenuItem
              key={d.deviceId || i}
              // The browser lists its default as "default"; nothing chosen means the same.
              selected={(speakerId || "default") === d.deviceId}
              onClick={() => {
                setSpeaker(d.deviceId === "default" ? "" : d.deviceId);
                setAnchor(null);
              }}
            >
              {d.label || `Speaker ${i + 1}`}
            </MenuItem>
          ))}
        <ListSubheader>Camera</ListSubheader>
        {cameras.length === 0 && <MenuItem disabled>No cameras found</MenuItem>}
        {cameras.map((d, i) => (
          <MenuItem
            key={d.deviceId || i}
            selected={chosen.video === d.deviceId}
            disabled={!cameraOn}
            onClick={() => pick("video", d.deviceId)}
          >
            {d.label || `Camera ${i + 1}`}
          </MenuItem>
        ))}
        {!cameraOn && cameras.length > 0 && <MenuItem disabled>Turn the camera on to switch it</MenuItem>}
        <ListSubheader>Camera quality</ListSubheader>
        {(Object.keys(CALL_VIDEO_QUALITIES) as CallVideoQuality[]).map((quality) => (
          <MenuItem
            key={quality}
            role="menuitemradio"
            aria-checked={videoQuality === quality}
            selected={videoQuality === quality}
            onClick={() => {
              setAnchor(null);
              void setVideoQuality(quality);
            }}
          >
            {CALL_VIDEO_QUALITIES[quality].label}
          </MenuItem>
        ))}
      </Menu>
    </>
  );
}
