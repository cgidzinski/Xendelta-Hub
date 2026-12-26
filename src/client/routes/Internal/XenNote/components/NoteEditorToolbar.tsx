import { useRef, type ReactElement } from "react";
import { Box, IconButton, Tooltip } from "@mui/material";
import { alpha } from "@mui/material/styles";
import AddPhotoAlternateOutlinedIcon from "@mui/icons-material/AddPhotoAlternateOutlined";
import CheckBoxOutlinedIcon from "@mui/icons-material/CheckBoxOutlined";
import LabelOutlinedIcon from "@mui/icons-material/LabelOutlined";
import NotificationsActiveIcon from "@mui/icons-material/NotificationsActive";
import NotificationsNoneIcon from "@mui/icons-material/NotificationsNone";
import ShareOutlinedIcon from "@mui/icons-material/ShareOutlined";
import PaletteOutlinedIcon from "@mui/icons-material/PaletteOutlined";
import type { XenNote } from "../../../../types/XenNote";

interface NoteEditorToolbarProps {
  readOnly: boolean;
  /** The saved note, or null while it is new (sharing and the reminder need a saved note). */
  live: XenNote | null;
  isList: boolean;
  /** Switch between text and a list. Omit for a note that is neither. */
  onToggleList?: () => void;
  addingPhotos: boolean;
  onAddPhotos: (files: File[]) => void;
  onColor: (anchor: HTMLElement) => void;
  onLabels: (anchor: HTMLElement) => void;
  onReminder: (anchor: HTMLElement) => void;
  /** Opens the Share dialog; for a read-only note it shows who has the note and lets the person leave it. */
  onShare: () => void;
}

interface Tool {
  label: string;
  icon: ReactElement;
  /** Set for a button that is on or off. */
  on?: boolean;
  disabled?: boolean;
  run: (anchor: HTMLElement) => void;
}

/** The note's tools, in one row below the content. */
export default function NoteEditorToolbar({
  readOnly,
  live,
  isList,
  onToggleList,
  addingPhotos,
  onAddPhotos,
  onColor,
  onLabels,
  onReminder,
  onShare,
}: NoteEditorToolbarProps) {
  const fileInput = useRef<HTMLInputElement>(null);
  const reminderOn = !!live?.reminder && !live.reminder.sent;

  const editTools: Tool[] = [
    {
      label: "Add photos",
      icon: <AddPhotoAlternateOutlinedIcon />,
      disabled: addingPhotos,
      run: () => fileInput.current?.click(),
    },
    ...(onToggleList ? [{ label: "Checkboxes", icon: <CheckBoxOutlinedIcon />, on: isList, run: onToggleList }] : []),
    { label: "Colour", icon: <PaletteOutlinedIcon />, run: onColor },
    { label: "Labels", icon: <LabelOutlinedIcon />, run: onLabels },
  ];
  const savedTools: Tool[] = [
    {
      label: "Reminder",
      icon: reminderOn ? <NotificationsActiveIcon color="primary" /> : <NotificationsNoneIcon />,
      run: onReminder,
    },
    { label: "Share", icon: <ShareOutlinedIcon />, run: onShare },
  ];

  return (
    <Box
      role="toolbar"
      aria-label="Note tools"
      sx={{
        display: "flex",
        alignItems: "center",
        // Keep the buttons clear of a phone's rounded corners and home bar.
        px: { xs: "max(4px, env(safe-area-inset-left))", sm: 1.5 },
        pt: 0.5,
        pb: { xs: "max(14px, env(safe-area-inset-bottom))", sm: 0.5 },
        borderTop: 1,
        flexShrink: 0,
        borderColor: "divider",
      }}
    >
      {!readOnly && (
        <input
          ref={fileInput}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(e) => {
            const files = Array.from(e.target.files ?? []);
            e.target.value = "";
            onAddPhotos(files);
          }}
        />
      )}
      {[...(readOnly ? [] : editTools), ...(live ? savedTools : [])].map((tool) => (
        <Tooltip key={tool.label} title={tool.label}>
          <span>
            <IconButton
              aria-label={tool.label}
              aria-pressed={tool.on}
              disabled={tool.disabled}
              onClick={(e) => tool.run(e.currentTarget)}
              sx={[
                { width: 44, height: 44 },
                !!tool.on && {
                  color: "primary.main",
                  bgcolor: (theme) => alpha(theme.palette.primary.main, 0.14),
                },
              ]}
            >
              {tool.icon}
            </IconButton>
          </span>
        </Tooltip>
      ))}
    </Box>
  );
}
