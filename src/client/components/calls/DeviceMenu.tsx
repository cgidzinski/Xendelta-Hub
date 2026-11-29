import { useEffect, useId, useState, type ReactNode } from "react";
import {
  Box,
  IconButton,
  LinearProgress,
  ListItemText,
  ListSubheader,
  Menu,
  MenuItem,
  Slider,
  Switch,
  Tooltip,
  Typography,
} from "@mui/material";
import SettingsIcon from "@mui/icons-material/Settings";
import {
  CALL_VIDEO_QUALITIES,
  canChooseSpeaker,
  canShareScreenSound,
  MAX_USER_VOLUME,
  type AudioProcessing,
  type CallVideoQuality,
} from "../../utils/callMedia";
import { meterPercent } from "../../utils/audioLevel";
import { useAudioLevel } from "../../hooks/calls/useAudioLevel";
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
  const { inputVolume, setInputVolume, outputVolume, setOutputVolume, muted, screenSound, setScreenSound } = useCall();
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
        <VolumeRow label="Microphone volume" value={inputVolume} onChange={setInputVolume}>
          <MicTest stream={local.stream} on={!!anchor && !muted} gain={inputVolume} muted={muted} />
        </VolumeRow>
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
        <ListSubheader>Sound</ListSubheader>
        <VolumeRow label="Call volume" value={outputVolume} onChange={setOutputVolume} />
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
        {canShareScreenSound() && <ListSubheader>Screen sharing</ListSubheader>}
        {canShareScreenSound() && (
          <MenuItem role="menuitemcheckbox" aria-checked={screenSound} onClick={() => setScreenSound(!screenSound)}>
            <ListItemText secondary="Next time you share">Share sound too</ListItemText>
            <Switch edge="end" size="small" checked={screenSound} tabIndex={-1} aria-hidden sx={{ ml: 2 }} />
          </MenuItem>
        )}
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

/** A volume slider in the menu, from silent to twice as loud. Its arrow keys move the slider, not the menu's focus. */
function VolumeRow(props: { label: string; value: number; onChange: (v: number) => void; children?: ReactNode }) {
  const id = useId();
  const percent = Math.round(props.value * 100);
  return (
    <Box sx={{ px: 2, pt: 0.5, pb: 1, width: 280, maxWidth: "100%" }} onKeyDown={(e) => e.stopPropagation()}>
      <Typography variant="body2" id={id}>
        {props.label}: {percent}%
      </Typography>
      <Slider
        size="small"
        value={percent}
        min={0}
        max={MAX_USER_VOLUME * 100}
        step={5}
        marks={[{ value: 100 }]}
        onChange={(_, v) => props.onChange((v as number) / 100)}
        aria-labelledby={id}
      />
      {props.children}
    </Box>
  );
}

/** The microphone test: a meter that moves with what the others hear from me, while the menu is open. */
function MicTest(props: { stream: MediaStream | null; on: boolean; gain: number; muted: boolean }) {
  const level = meterPercent(useAudioLevel(props.stream, props.on), props.gain);
  return (
    <>
      <LinearProgress
        variant="determinate"
        value={level}
        color="success"
        aria-label="Microphone level"
        sx={{ height: 6, "& .MuiLinearProgress-bar": { transition: "none" } }}
      />
      <Typography variant="caption" color="text.secondary">
        {props.muted
          ? "Unmute to test your microphone."
          : "Talk to test your microphone: the bar moves with your voice."}
      </Typography>
    </>
  );
}
