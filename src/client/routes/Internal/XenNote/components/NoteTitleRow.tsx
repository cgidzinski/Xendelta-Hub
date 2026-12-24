import { useRef } from "react";
import { Box, IconButton, InputBase, Tooltip, Typography } from "@mui/material";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import MoreVertIcon from "@mui/icons-material/MoreVert";
import PushPinIcon from "@mui/icons-material/PushPin";
import PushPinOutlinedIcon from "@mui/icons-material/PushPinOutlined";

interface NoteTitleRowProps {
  title: string;
  pinned: boolean;
  readOnly: boolean;
  /** "Saving…", "Saved" or "View only". */
  status: string;
  onTitle: (title: string) => void;
  onTogglePin: () => void;
  onMore?: (anchor: HTMLElement) => void;
  moreOpen: boolean;
  /** Saves the note and closes it. */
  onClose: () => void;
}

const buttonSx = { width: 44, height: 44 } as const;

/** The top of an open note: back (which saves), whether it is saved, pin and more; then the title. */
export default function NoteTitleRow({
  title,
  pinned,
  readOnly,
  status,
  onTitle,
  onTogglePin,
  onMore,
  moreOpen,
  onClose,
}: NoteTitleRowProps) {
  const titleInput = useRef<HTMLInputElement>(null);

  return (
    <>
      <Box sx={{ display: "flex", alignItems: "center", px: { xs: 0.5, sm: 1.5 }, py: 0.75, flexShrink: 0 }}>
        <Tooltip title={readOnly ? "Back" : "Save and go back"}>
          <IconButton aria-label={readOnly ? "Back" : "Save and go back"} onClick={onClose} sx={buttonSx}>
            <ArrowBackIcon />
          </IconButton>
        </Tooltip>
        <Typography variant="caption" color="text.secondary" role="status" sx={{ flex: 1, pl: 0.5 }}>
          {status}
        </Typography>
        {!readOnly && (
          <Tooltip title={pinned ? "Unpin" : "Pin"}>
            <IconButton aria-label={pinned ? "Unpin" : "Pin"} aria-pressed={pinned} onClick={onTogglePin} sx={buttonSx}>
              {pinned ? <PushPinIcon color="primary" /> : <PushPinOutlinedIcon />}
            </IconButton>
          </Tooltip>
        )}
        {onMore && (
          <Tooltip title="More note actions">
            <IconButton
              aria-label="More note actions"
              aria-haspopup="menu"
              aria-expanded={moreOpen}
              onClick={(e) => onMore(e.currentTarget)}
              sx={buttonSx}
            >
              <MoreVertIcon />
            </IconButton>
          </Tooltip>
        )}
      </Box>
      <Box sx={{ px: { xs: 2, sm: 3 }, flexShrink: 0 }}>
        <InputBase
          inputRef={titleInput}
          fullWidth
          placeholder="Untitled note"
          value={title}
          onChange={(e) => onTitle(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter" || readOnly || e.nativeEvent.isComposing) return;
            e.preventDefault();
            // Enter in the title moves to the body: the block editor, the text/caption field, or the first list item.
            const dialog = titleInput.current?.closest('[role="dialog"]');
            dialog
              ?.querySelector<HTMLElement>(
                '[role="textbox"][aria-label="Note"], textarea[aria-label="Note"], textarea[aria-label="Caption"], .MuiDialogContent-root input[type="text"]',
              )
              ?.focus();
          }}
          readOnly={readOnly}
          slotProps={{ input: { maxLength: 200, "aria-label": "Title" } }}
          sx={{ minHeight: 48, fontSize: { xs: 24, sm: 28 }, fontWeight: 600, letterSpacing: "-0.01em" }}
        />
      </Box>
    </>
  );
}
