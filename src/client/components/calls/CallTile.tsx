import { useEffect, useRef, type ReactNode } from "react";
import { Box, Typography } from "@mui/material";
import MicOffIcon from "@mui/icons-material/MicOff";
import HeadsetOffIcon from "@mui/icons-material/HeadsetOff";
import ScreenShareIcon from "@mui/icons-material/ScreenShare";
import type { Cosmetics } from "@shared/cosmetics";
import UserAvatar from "../user/UserAvatar";
import UserName from "../user/UserName";

interface Props {
  name: string;
  avatar?: string;
  /** What they wear, so their frame and name colour show here too. */
  cosmetics?: Cosmetics;
  /** The picture to show (a camera or a screen). Without it, the person's avatar. */
  stream?: MediaStream | null;
  muted?: boolean;
  deafened?: boolean;
  speaking?: boolean;
  /** Your own tile: mirrored, and never played back (you would hear yourself). */
  self?: boolean;
  /** A shared screen rather than a camera: shown whole instead of cropped. */
  screen?: boolean;
  /** Buttons for this person, shown in the tile's corner. */
  actions?: ReactNode;
}

/** One person in the call: their video (or avatar), their name, whether they are muted, and a ring when they are talking. */
export default function CallTile({
  name,
  avatar,
  cosmetics,
  stream,
  muted,
  deafened,
  speaking,
  self,
  screen,
  actions,
}: Props) {
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (video.current) video.current.srcObject = stream ?? null;
  }, [stream]);
  const showVideo = !!stream && stream.getVideoTracks().length > 0;

  return (
    <Box
      sx={{
        position: "relative",
        minWidth: 0,
        minHeight: 0,
        borderRadius: 2,
        overflow: "hidden",
        bgcolor: "action.hover",
        outline: 3,
        outlineStyle: "solid",
        outlineColor: speaking ? "success.main" : "transparent",
        transition: "outline-color 0.15s",
        "@media (prefers-reduced-motion: reduce)": { transition: "none" },
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        aspectRatio: "16 / 10",
      }}
      aria-label={`${name}${screen ? "'s screen" : ""}${speaking ? ", speaking" : ""}${muted ? ", muted" : ""}${deafened ? ", deafened" : ""}`}
      role="group"
    >
      {showVideo ? (
        <Box
          component="video"
          ref={video}
          autoPlay
          playsInline
          muted
          sx={{
            width: "100%",
            height: "100%",
            objectFit: screen ? "contain" : "cover",
            transform: self && !screen ? "scaleX(-1)" : "none",
          }}
        />
      ) : (
        <UserAvatar user={{ avatar, cosmetics }} sx={{ width: 72, height: 72, fontSize: 28 }}>
          {name[0]?.toUpperCase()}
        </UserAvatar>
      )}
      {actions && <Box sx={{ position: "absolute", top: 8, right: 8 }}>{actions}</Box>}
      <Box
        sx={{
          position: "absolute",
          left: 8,
          bottom: 8,
          display: "flex",
          alignItems: "center",
          gap: 0.5,
          px: 1,
          py: 0.25,
          borderRadius: 1,
          bgcolor: "background.paper",
          opacity: 0.92,
        }}
      >
        {screen && <ScreenShareIcon sx={{ fontSize: 14 }} aria-hidden />}
        {muted && <MicOffIcon sx={{ fontSize: 14 }} color="error" aria-hidden />}
        {deafened && <HeadsetOffIcon sx={{ fontSize: 14 }} color="error" aria-hidden />}
        <Typography variant="caption" noWrap>
          {self ? "You" : <UserName user={{ username: name, cosmetics }} />}
          {screen ? "'s screen" : ""}
        </Typography>
      </Box>
    </Box>
  );
}
