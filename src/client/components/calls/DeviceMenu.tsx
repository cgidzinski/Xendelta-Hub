import { useEffect, useId, useRef, useState, type ReactNode } from "react";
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
import { RADIUS } from "../../theme";
import { useCall } from "../../contexts/CallContext";
import { canUseAsPttKey, hasKeyboard, keyLabel } from "../../utils/pushToTalk";
import type { InputMode } from "../../utils/micProcessing";
import { BACKGROUND_LABELS } from "../../utils/cameraBackground";
import BackgroundDialog from "./BackgroundDialog";

const PROCESSING: Array<[keyof AudioProcessing, string]> = [
  ["noiseSuppression", "Noise suppression"],
  ["echoCancellation", "Echo cancellation"],
  ["autoGainControl", "Automatic volume"],
];

const INPUT_MODES: Array<[InputMode, string, string]> = [
  ["voice", "Voice activity", "When you talk louder than the line"],
  ["push", "Push to talk", "Only while you hold a key or the Talk button"],
];

/** A settings button for the call: pick which microphone, speaker and camera to use. Names appear once the browser has allowed them. */
export default function DeviceMenu() {
  const { switchDevice, cameraOn, local, videoQuality, setVideoQuality } = useCall();
  const { speakerId, setSpeaker, processing, setProcessing, sounds, setSounds } = useCall();
  const { inputVolume, setInputVolume, outputVolume, setOutputVolume, muted, screenSound, setScreenSound } = useCall();
  const { inputMode, setInputMode, sensitivity, setSensitivity, pttKey, setPttKey } = useCall();
  const { noiseFilter, setNoiseFilter } = useCall();
  const { background, cameraId } = useCall();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [backgroundOpen, setBackgroundOpen] = useState(false);
  const keyboard = hasKeyboard();
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const chosen = {
    audio: local.stream?.getAudioTracks()[0]?.getSettings().deviceId,
    // The camera's own id: with a background, the picture sent is a processed one without an id.
    video: cameraId,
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
          <MicTest on={!!anchor && !muted} />
        </VolumeRow>
        <ListSubheader>Send my voice</ListSubheader>
        {INPUT_MODES.map(([mode, label, hint]) => (
          <MenuItem
            key={mode}
            role="menuitemradio"
            aria-checked={inputMode === mode}
            selected={inputMode === mode}
            onClick={() => setInputMode(mode)}
          >
            <ListItemText secondary={hint}>{label}</ListItemText>
          </MenuItem>
        ))}
        {inputMode === "voice" && <SensitivityRow value={sensitivity} onChange={setSensitivity} />}
        {inputMode === "push" && keyboard && <PttKeyRow value={pttKey} onChange={setPttKey} />}
        {inputMode === "push" && (
          <Typography
            variant="caption"
            color="text.secondary"
            component="p"
            sx={{ px: 2, pb: 1, width: 280, maxWidth: "100%" }}
          >
            {keyboard
              ? "The key only works while this window is in front (browsers don't pass keys to other windows). You can also hold Talk in the call controls."
              : "Hold Talk in the call controls while you speak."}
          </Typography>
        )}
        <ListSubheader>Microphone sound</ListSubheader>
        {PROCESSING.flatMap(([key, label]) => [
          <MenuItem
            key={key}
            role="menuitemcheckbox"
            aria-checked={processing[key]}
            onClick={() => setProcessing({ ...processing, [key]: !processing[key] })}
          >
            <ListItemText>{label}</ListItemText>
            {/* The row is the control; the switch only shows its state. */}
            <Switch edge="end" size="small" checked={processing[key]} tabIndex={-1} aria-hidden sx={{ ml: 2 }} />
          </MenuItem>,
          // The stronger filter sits under the browser's own, which it adds to.
          ...(key === "noiseSuppression"
            ? [
                <MenuItem
                  key="noiseFilter"
                  role="menuitemcheckbox"
                  aria-checked={noiseFilter}
                  onClick={() => setNoiseFilter(!noiseFilter)}
                >
                  <ListItemText secondary="Removes more background noise, like typing or fans">
                    Stronger noise filter
                  </ListItemText>
                  <Switch edge="end" size="small" checked={noiseFilter} tabIndex={-1} aria-hidden sx={{ ml: 2 }} />
                </MenuItem>,
              ]
            : []),
        ])}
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
        <MenuItem
          onClick={() => {
            setAnchor(null);
            setBackgroundOpen(true);
          }}
        >
          <ListItemText secondary={BACKGROUND_LABELS[background]}>Background</ListItemText>
        </MenuItem>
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
      <BackgroundDialog open={backgroundOpen} onClose={() => setBackgroundOpen(false)} />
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

/**
 * The microphone test: a meter that moves with my voice while the menu is open. It reads the microphone after its volume
 * and before the gate (see micProcessing's METER_STAGE), so in voice activity the line drawn on it is exactly where the
 * gate opens, and the bar is green while the others can hear me.
 */
function MicTest(props: { on: boolean }) {
  const { local, micMonitor, inputVolume, inputMode, sensitivity, talking, muted } = useCall();
  // Without a chain the microphone is sent as it is, at 100%; the chain's own monitor already has the volume in it.
  const level = meterPercent(useAudioLevel(micMonitor ?? local.stream, props.on), micMonitor ? 1 : inputVolume);
  const line = inputMode === "voice" && sensitivity > 0 ? sensitivity : null;
  const heard = !muted && (inputMode === "push" ? talking : line === null || level >= line);
  return (
    <>
      <Box sx={{ position: "relative" }}>
        <LinearProgress
          variant="determinate"
          value={level}
          color={heard ? "success" : "inherit"}
          aria-label="Microphone level"
          sx={{
            height: 6,
            color: heard ? undefined : "text.disabled",
            "& .MuiLinearProgress-bar": { transition: "none" },
          }}
        />
        {line !== null && (
          <Box
            aria-hidden
            sx={{
              position: "absolute",
              top: -2,
              bottom: -2,
              left: `${line}%`,
              width: 2,
              ml: "-1px",
              bgcolor: "text.primary",
              borderRadius: RADIUS.sm,
            }}
          />
        )}
      </Box>
      <Typography variant="caption" color="text.secondary">
        {muted
          ? "Unmute to test your microphone."
          : inputMode === "push"
            ? "Hold your push-to-talk key or Talk: the bar turns green while you are heard."
            : line !== null
              ? "Talk to test: you are heard while the bar is green, past the line."
              : "Talk to test your microphone: the bar moves with your voice."}
      </Typography>
    </>
  );
}

/** The voice-activity line: how loud I must be before I'm sent, on the meter's scale just above it. */
function SensitivityRow(props: { value: number; onChange: (v: number) => void }) {
  const id = useId();
  return (
    <Box sx={{ px: 2, pt: 0.5, pb: 1, width: 280, maxWidth: "100%" }} onKeyDown={(e) => e.stopPropagation()}>
      <Typography variant="body2" id={id}>
        {props.value === 0 ? "Sensitivity: always on" : `Sensitivity line: ${props.value}%`}
      </Typography>
      <Slider
        size="small"
        value={props.value}
        min={0}
        max={100}
        step={1}
        onChange={(_, v) => props.onChange(v as number)}
        aria-labelledby={id}
        aria-valuetext={props.value === 0 ? "Always on" : `${props.value}%`}
      />
      <Typography variant="caption" color="text.secondary" component="p">
        Move the line just above the bar when you are quiet. At 0 your microphone is always on.
      </Typography>
    </Box>
  );
}

/** The push-to-talk key: press the row, then the key to use. Escape keeps the one there was. */
function PttKeyRow(props: { value: string; onChange: (code: string) => void }) {
  const [recording, setRecording] = useState(false);
  // The key just chosen: its release mustn't also press the row (Space does on key up).
  const chose = useRef(false);
  return (
    <MenuItem
      onClick={() => setRecording(true)}
      onBlur={() => setRecording(false)}
      onKeyDown={(e) => {
        if (!recording) return;
        // Every key goes to the recorder, not the menu or push to talk.
        e.preventDefault();
        e.stopPropagation();
        if (e.code === "Escape") setRecording(false);
        else if (canUseAsPttKey(e.code)) {
          props.onChange(e.code);
          chose.current = true;
          setRecording(false);
        }
      }}
      onKeyUp={(e) => {
        if (!chose.current) return;
        chose.current = false;
        e.preventDefault();
      }}
      aria-label={recording ? "Press the key to use for push to talk" : `Push-to-talk key: ${keyLabel(props.value)}`}
    >
      <ListItemText secondary={recording ? "Press a key now (Esc to cancel)" : "Press to change"}>
        Push-to-talk key
      </ListItemText>
      <Typography
        variant="body2"
        sx={{ ml: 2, px: 1, border: 1, borderColor: "divider", borderRadius: RADIUS.sm, fontWeight: 600 }}
      >
        {recording ? "…" : keyLabel(props.value)}
      </Typography>
    </MenuItem>
  );
}
