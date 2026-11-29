import { useState, type MouseEvent, type ReactNode } from "react";
import { Menu, MenuItem } from "@mui/material";
import { useSnackbar } from "notistack";
import { CHAT_MUTE_OPTIONS } from "@shared/chat";
import { useChatActions } from "../../hooks/chat/useChat";
import { muteEndLabel, stillMuted } from "../../utils/mute";

interface Props {
  conversationId: string;
  muted: boolean;
  mutedUntil?: string | null;
  /** The button that opens it. `label` says what pressing it will do. */
  children: (button: { muted: boolean; label: string; onClick: (e: MouseEvent<HTMLElement>) => void }) => ReactNode;
}

/** Mute a chat or channel for a while or until further notice; once muted, the same button unmutes it. */
export default function MuteMenu({ conversationId, muted, mutedUntil, children }: Props) {
  const { setMine } = useChatActions();
  const { enqueueSnackbar } = useSnackbar();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const on = stillMuted(muted, mutedUntil);

  const save = (next: { muted: boolean; muteMinutes?: number }) => {
    setAnchor(null);
    setMine.mutate(
      { conversationId, ...next },
      { onError: () => enqueueSnackbar("Couldn't change notifications", { variant: "error" }) },
    );
  };

  return (
    <>
      {children({
        muted: on,
        label: !on
          ? "Mute notifications"
          : mutedUntil
            ? `Unmute (muted until ${muteEndLabel(mutedUntil)})`
            : "Unmute notifications",
        onClick: (e) => (on ? save({ muted: false }) : setAnchor(e.currentTarget)),
      })}
      <Menu open={!!anchor} anchorEl={anchor} onClose={() => setAnchor(null)}>
        {CHAT_MUTE_OPTIONS.map((option) => (
          <MenuItem key={option.minutes} onClick={() => save({ muted: true, muteMinutes: option.minutes })}>
            {option.label}
          </MenuItem>
        ))}
        <MenuItem onClick={() => save({ muted: true })}>Until I unmute it</MenuItem>
      </Menu>
    </>
  );
}
