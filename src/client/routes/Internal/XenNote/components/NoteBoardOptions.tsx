import { useState } from "react";
import { Divider, IconButton, ListItemIcon, ListSubheader, Menu, MenuItem, Tooltip } from "@mui/material";
import CheckIcon from "@mui/icons-material/Check";
import ChecklistIcon from "@mui/icons-material/Checklist";
import TuneIcon from "@mui/icons-material/Tune";
import { NOTE_SORTS, type NoteSort } from "../noteSort";

interface NoteBoardOptionsProps {
  sort: NoteSort;
  onSort: (sort: NoteSort) => void;
  selecting: boolean;
  canSelect: boolean;
  onSelecting: (on: boolean) => void;
}

/** The board's options, behind one button: its order, and choosing several notes to change together. */
export default function NoteBoardOptions({ sort, onSort, selecting, canSelect, onSelecting }: NoteBoardOptionsProps) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const close = () => setAnchor(null);
  return (
    <>
      <Tooltip title="Sort and select">
        <IconButton
          aria-label="Sort and select"
          aria-haspopup="menu"
          aria-expanded={!!anchor}
          onClick={(e) => setAnchor(e.currentTarget)}
          sx={{ width: 44, height: 44, flexShrink: 0 }}
        >
          <TuneIcon />
        </IconButton>
      </Tooltip>
      <Menu
        anchorEl={anchor}
        open={!!anchor}
        onClose={close}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        transformOrigin={{ vertical: "top", horizontal: "right" }}
        slotProps={{ list: { "aria-label": "Sort and select" } }}
      >
        <ListSubheader role="presentation" sx={{ bgcolor: "transparent", lineHeight: 2.5 }}>
          Sort by
        </ListSubheader>
        {NOTE_SORTS.map((s) => (
          <MenuItem
            key={s.value}
            role="menuitemradio"
            aria-checked={s.value === sort}
            onClick={() => {
              onSort(s.value);
              close();
            }}
          >
            <ListItemIcon>{s.value === sort && <CheckIcon fontSize="small" color="primary" />}</ListItemIcon>
            {s.label}
          </MenuItem>
        ))}
        <Divider />
        <MenuItem
          disabled={!selecting && !canSelect}
          onClick={() => {
            onSelecting(!selecting);
            close();
          }}
        >
          <ListItemIcon>
            <ChecklistIcon fontSize="small" />
          </ListItemIcon>
          {selecting ? "Stop selecting" : "Select notes"}
        </MenuItem>
      </Menu>
    </>
  );
}
