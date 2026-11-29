import { useState, type ReactNode } from "react";
import { Box, ButtonBase, IconButton, ListItemIcon, Menu, MenuItem, Tooltip } from "@mui/material";
import { alpha } from "@mui/material/styles";
import DragIndicatorIcon from "@mui/icons-material/DragIndicator";
import ContentCopyOutlinedIcon from "@mui/icons-material/ContentCopyOutlined";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import MoreVertIcon from "@mui/icons-material/MoreVert";
import ArrowUpwardIcon from "@mui/icons-material/ArrowUpward";
import ArrowDownwardIcon from "@mui/icons-material/ArrowDownward";
import type { FormItem } from "@shared/xenforms/form";
import type { DragState } from "./useItemDrag";

interface Props {
  item: FormItem;
  selected: boolean;
  editable: boolean;
  drag: DragState | null;
  /** Spread onto the grip: pointer and keyboard reordering. */
  grip: Record<string, unknown>;
  label: string;
  onSelect: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onMove: (delta: -1 | 1) => void;
  /** The collapsed view. */
  preview: ReactNode;
  /** The open editor; gets the duplicate/delete/more buttons to place in its footer. */
  editor: (actions: ReactNode) => ReactNode;
}

/** One question, text or picture in the builder: a preview until chosen, then its editor, with a grip to reorder. */
export default function ItemCard({
  item,
  selected,
  editable,
  drag,
  grip,
  label,
  onSelect,
  onDuplicate,
  onDelete,
  onMove,
  preview,
  editor,
}: Props) {
  const [menu, setMenu] = useState<HTMLElement | null>(null);
  const dragging = drag?.id === item.id;
  const target = drag && drag.over === item.id && drag.id !== item.id;

  const actions = (
    <>
      <Tooltip title="Duplicate">
        <IconButton aria-label="Duplicate" onClick={onDuplicate} sx={{ width: 44, height: 44 }}>
          <ContentCopyOutlinedIcon fontSize="small" />
        </IconButton>
      </Tooltip>
      <Tooltip title="Delete">
        <IconButton aria-label="Delete" onClick={onDelete} sx={{ width: 44, height: 44 }}>
          <DeleteOutlineIcon fontSize="small" />
        </IconButton>
      </Tooltip>
      <IconButton aria-label="More" onClick={(e) => setMenu(e.currentTarget)} sx={{ width: 44, height: 44 }}>
        <MoreVertIcon fontSize="small" />
      </IconButton>
      <Menu anchorEl={menu} open={!!menu} onClose={() => setMenu(null)}>
        <MenuItem
          onClick={() => {
            setMenu(null);
            onMove(-1);
          }}
        >
          <ListItemIcon>
            <ArrowUpwardIcon fontSize="small" />
          </ListItemIcon>
          Move up
        </MenuItem>
        <MenuItem
          onClick={() => {
            setMenu(null);
            onMove(1);
          }}
        >
          <ListItemIcon>
            <ArrowDownwardIcon fontSize="small" />
          </ListItemIcon>
          Move down
        </MenuItem>
      </Menu>
    </>
  );

  return (
    <Box
      data-form-item={item.id}
      sx={(theme) => ({
        position: "relative",
        border: selected ? 2 : 1,
        borderColor: selected ? "primary.main" : "divider",
        borderRadius: 2,
        bgcolor: "background.paper",
        opacity: dragging ? 0.4 : 1,
        boxShadow: target ? `0 0 0 2px ${alpha(theme.palette.primary.main, 0.8)}` : "none",
      })}
    >
      {editable && (
        <Box
          {...grip}
          aria-label={`Reorder ${label}`}
          sx={{
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            height: 24,
            color: "text.disabled",
            cursor: "grab",
            touchAction: "none",
            borderRadius: 2,
            "&:focus-visible": { outline: 2, outlineColor: "primary.main", outlineStyle: "solid" },
          }}
        >
          <DragIndicatorIcon fontSize="small" sx={{ transform: "rotate(90deg)" }} />
        </Box>
      )}
      {selected && editable ? (
        <Box sx={{ px: { xs: 2, sm: 3 }, pb: 1.5, pt: 0.5 }}>{editor(actions)}</Box>
      ) : (
        <ButtonBase
          onClick={onSelect}
          disabled={!editable}
          aria-label={editable ? `Edit ${label}` : undefined}
          sx={{
            display: "block",
            width: "100%",
            textAlign: "left",
            px: { xs: 2, sm: 3 },
            pb: 2,
            pt: editable ? 0.5 : 2,
            borderRadius: 2,
          }}
        >
          {preview}
        </ButtonBase>
      )}
    </Box>
  );
}
