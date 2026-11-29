import { useState } from "react";
import { Box, FormControlLabel, IconButton, Popover, Slider, Switch, Tooltip, Typography } from "@mui/material";
import VolumeUpIcon from "@mui/icons-material/VolumeUp";
import VolumeOffIcon from "@mui/icons-material/VolumeOff";
import { useCall } from "../../contexts/CallContext";
import { AS_SENT, MAX_USER_VOLUME } from "../../utils/callMedia";
import { overlayButtonSx } from "../ui/surfaceStyles";

/** On someone's tile: how loud they are for me, and a switch to silence them. Nobody else is affected or told. */
export default function PersonVolume({ userId, name }: { userId: string; name: string }) {
  const { userAudio, setUserAudio } = useCall();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const mine = userAudio[userId] ?? AS_SENT;
  const percent = Math.round(mine.volume * 100);
  const label = `Volume for ${name}`;

  return (
    <>
      <Tooltip title={label}>
        <IconButton
          size="small"
          onClick={(e) => setAnchor(e.currentTarget)}
          aria-label={label}
          aria-haspopup="dialog"
          sx={overlayButtonSx.dark}
        >
          {mine.muted || percent === 0 ? <VolumeOffIcon fontSize="small" /> : <VolumeUpIcon fontSize="small" />}
        </IconButton>
      </Tooltip>
      <Popover
        open={!!anchor}
        anchorEl={anchor}
        onClose={() => setAnchor(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        transformOrigin={{ vertical: "top", horizontal: "right" }}
      >
        <Box sx={{ width: 240, px: 2.5, py: 1.5 }}>
          <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>
            {name}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            Volume for you: {percent}%
          </Typography>
          <Slider
            value={percent}
            min={0}
            max={MAX_USER_VOLUME * 100}
            step={5}
            marks={[{ value: 100 }]}
            disabled={mine.muted}
            onChange={(_, v) => setUserAudio(userId, { volume: (v as number) / 100 })}
            aria-label={label}
          />
          <FormControlLabel
            control={<Switch checked={mine.muted} onChange={(_, on) => setUserAudio(userId, { muted: on })} />}
            label="Mute for me"
          />
        </Box>
      </Popover>
    </>
  );
}
