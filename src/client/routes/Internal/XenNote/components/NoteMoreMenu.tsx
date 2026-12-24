import { Divider, ListItemIcon, Menu, MenuItem } from "@mui/material";
import ArchiveOutlinedIcon from "@mui/icons-material/ArchiveOutlined";
import CheckBoxOutlinedIcon from "@mui/icons-material/CheckBoxOutlined";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import HistoryIcon from "@mui/icons-material/History";
import CodeIcon from "@mui/icons-material/Code";

interface NoteMoreMenuProps {
  anchor: HTMLElement | null;
  /** Whether archive and history are available. */
  saved: boolean;
  archived: boolean;
  /** Only for a link or photo note; a text note or list has its own button for it. */
  onMakeList?: () => void;
  /** Write a text note as Markdown. */
  onSource?: () => void;
  onToggleArchived: () => void;
  onHistory: () => void;
  onDelete?: () => void;
  onClose: () => void;
}

/** Secondary note actions, from the top bar. */
export default function NoteMoreMenu({
  anchor,
  saved,
  archived,
  onMakeList,
  onSource,
  onToggleArchived,
  onHistory,
  onDelete,
  onClose,
}: NoteMoreMenuProps) {
  return (
    <Menu
      anchorEl={anchor}
      open={!!anchor}
      onClose={onClose}
      anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
      transformOrigin={{ vertical: "top", horizontal: "right" }}
      slotProps={{ list: { "aria-label": "More note actions" } }}
    >
      {onSource && (
        <MenuItem
          onClick={() => {
            onClose();
            onSource();
          }}
        >
          <ListItemIcon>
            <CodeIcon fontSize="small" />
          </ListItemIcon>
          Edit Markdown source
        </MenuItem>
      )}
      {onMakeList && (
        <MenuItem
          onClick={() => {
            onClose();
            onMakeList();
          }}
        >
          <ListItemIcon>
            <CheckBoxOutlinedIcon fontSize="small" />
          </ListItemIcon>
          Turn into a list
        </MenuItem>
      )}
      {saved && (
        <MenuItem
          onClick={() => {
            onClose();
            onToggleArchived();
          }}
        >
          <ListItemIcon>
            <ArchiveOutlinedIcon fontSize="small" />
          </ListItemIcon>
          {archived ? "Unarchive" : "Archive"}
        </MenuItem>
      )}
      {saved && (
        <MenuItem
          onClick={() => {
            onClose();
            onHistory();
          }}
        >
          <ListItemIcon>
            <HistoryIcon fontSize="small" />
          </ListItemIcon>
          History
        </MenuItem>
      )}
      {onDelete && <Divider />}
      {onDelete && (
        <MenuItem
          onClick={() => {
            onClose();
            onDelete();
          }}
          sx={{ color: "error.main" }}
        >
          <ListItemIcon sx={{ color: "inherit" }}>
            <DeleteOutlineIcon fontSize="small" />
          </ListItemIcon>
          Move to Trash
        </MenuItem>
      )}
    </Menu>
  );
}
