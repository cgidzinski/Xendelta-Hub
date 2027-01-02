import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Box, ButtonBase, Typography } from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import { linkRows, type QuickLink, type TileSize, type WidgetOf } from "@shared/xenstart";
import { RADIUS } from "../../../../theme";
import { CARD_BLUR, tileRadii } from "../pageStyle";
import { ghostSx, useDrag } from "../useDrag";
import WidgetTitle from "../widgets/WidgetTitle";
import LinkIconImage from "./LinkIconImage";
import { tileAt } from "./tileAt";

/** A box in this group or another one. Without a slot, the first empty box of that group. */
type Target = { group: string; slot?: number };

interface Props {
  group: WidgetOf<"links">;
  /** Its links can be changed: the group is selected in edit mode. */
  editing: boolean;
  /** The page is in edit mode. */
  customizing: boolean;
  /** The empty box a link is being added to. */
  adding?: number;
  /** The link whose settings are open. */
  selected?: string;
  onAdd: (slot: number) => void;
  onEdit: (link: QuickLink, byKeyboard: boolean) => void;
  onDelete: (link: QuickLink) => void;
  onMove: (id: string, groupId: string, slot?: number) => void;
  /** The other group a link is being dragged over. */
  onReceiver: (groupId?: string) => void;
}

const tileWidths: Record<TileSize, number> = { small: 68, medium: 88, large: 120 };
/** A small tile is only its icon, so that is larger than it would be over a title. */
const iconWidths: Record<TileSize, number> = { small: 32, medium: 30, large: 38 };
const GAP = 8;
/** Any smaller and a link is hard to tap. */
const MIN_TILE = 48;
/** The narrowest tile with room for a title's second line. A circle has less room at the bottom. */
const TWO_LINE_TILE = { square: 64, circle: 84 } as const;

/** The icons on a link that is being edited: on its top edge, clear of the website's own icon. */
const badgeSx = {
  position: "absolute",
  top: -8,
  display: "grid",
  placeItems: "center",
  width: 20,
  height: 20,
  borderRadius: RADIUS.sm,
} as const;

export default function QuickLinks({
  group,
  editing,
  customizing,
  adding,
  selected,
  onAdd,
  onEdit,
  onDelete,
  onMove,
  onReceiver,
}: Props) {
  const { items, columns, tileSize, shape } = group;
  const labels = group.labels && tileSize !== "small";
  const slots = linkRows(group) * columns;
  const grid = useRef<HTMLDivElement>(null);
  const [announcement, setAnnouncement] = useState("");
  const { drag, handleProps, ghost } = useDrag<Target>({
    targetAt: (x, y, dragged) => {
      const over = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-links]");
      const id = over?.dataset.widget;
      const tile = over && tileAt(over, x, y);
      const target: Target | undefined =
        id && tile && tile.link !== dragged
          ? { group: id, slot: tile.slot }
          : id && id !== group.id
            ? { group: id }
            : undefined;
      onReceiver(target?.group !== group.id ? target?.group : undefined);
      return target;
    },
    onDrop: (id, target) => {
      onReceiver(undefined);
      onMove(id, target.group, target.slot);
    },
  });
  // A link that moves along the grid can lose the focus on its way.
  const movedByKey = useRef<string>(undefined);
  useEffect(() => {
    if (movedByKey.current)
      grid.current?.querySelector<HTMLElement>(`[data-link="${movedByKey.current}"] > button`)?.focus();
    movedByKey.current = undefined;
  }, [items]);
  const moveByKey = (event: KeyboardEvent, { id, slot }: QuickLink) => {
    if (!grid.current) return;
    const perRow = getComputedStyle(grid.current).gridTemplateColumns.split(" ").length;
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -perRow, ArrowDown: perRow }[event.key];
    if (!step) return;
    event.preventDefault();
    const next = slot + step;
    if (next < 0 || next >= slots) return;
    movedByKey.current = id;
    onMove(id, group.id, next);
    setAnnouncement(`Moved to ${boxName(next)}.`);
  };
  const boxName = (slot: number) => `row ${Math.floor(slot / columns) + 1}, column ${(slot % columns) + 1}`;

  const width = tileWidths[tileSize];
  const borderRadius = tileRadii[shape];
  const faceSx = {
    width: "100%",
    height: "100%",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: 0.65,
    // A circle is narrower where the label is.
    px: shape === "circle" ? 1.5 : 0.75,
    overflow: "hidden",
    borderRadius,
    color: "inherit",
    textDecoration: "none",
    "&:hover": { bgcolor: "action.hover" },
    "&.Mui-focusVisible": { outline: "2px solid", outlineColor: "primary.main", outlineOffset: -2 },
  } as const;
  const tileSx = {
    position: "relative",
    minWidth: 0,
    aspectRatio: "1",
    containerType: "inline-size",
    border: "1px solid",
    borderColor: "divider",
    borderRadius,
    bgcolor: "background.paper",
    color: "text.primary",
    backdropFilter: CARD_BLUR,
  } as const;
  const labelSx = {
    maxWidth: "100%",
    display: "-webkit-box",
    WebkitBoxOrient: "vertical",
    WebkitLineClamp: 1,
    overflow: "hidden",
    overflowWrap: "anywhere",
    textAlign: "center",
    lineHeight: 1.2,
    flexShrink: 0,
    [`@container (min-width: ${TWO_LINE_TILE[shape === "circle" ? "circle" : "square"]}px)`]: { WebkitLineClamp: 2 },
  } as const;
  const markedSx = { outline: "2px solid", outlineColor: "primary.main" } as const;

  const face = (link: QuickLink): ReactNode => (
    <>
      <LinkIconImage
        key={`${link.url} ${link.iconUrl}`}
        site={link.url}
        label={link.label}
        url={link.iconUrl}
        own={link.ownIcon}
        size={iconWidths[tileSize]}
      />
      {labels && (
        <Typography variant="caption" sx={labelSx}>
          {link.label}
        </Typography>
      )}
    </>
  );
  const over = drag?.target?.group === group.id ? drag.target.slot : undefined;

  return (
    <>
      <WidgetTitle title={group.title} />
      <Box
        ref={grid}
        sx={{
          display: "grid",
          // Tiles shrink before a row breaks up.
          gridTemplateColumns: `repeat(auto-fill, minmax(max(${MIN_TILE}px, calc((100% - ${(columns - 1) * GAP}px) / ${columns} - 0.1px)), 1fr))`,
          gap: `${GAP}px`,
          maxWidth: columns * (width + GAP) - GAP,
          mx: "auto",
        }}
      >
        {Array.from({ length: slots }, (_, slot) => {
          const link = items.find((item) => item.slot === slot);
          return link ? (
            <Box
              key={link.id}
              data-link={link.id}
              data-slot={slot}
              sx={{
                ...tileSx,
                ...((over === slot || (editing && selected === link.id)) && markedSx),
                ...(drag?.id === link.id && { opacity: 0.4 }),
                ...(editing && { pointerEvents: "auto" }),
              }}
            >
              {editing ? (
                <>
                  <ButtonBase
                    {...handleProps(link.id, { touch: true, copy: (handle) => handle.parentElement })}
                    disableRipple
                    onClick={(event) => onEdit(link, event.detail === 0)}
                    onKeyDown={(event) => moveByKey(event, link)}
                    aria-label={`Edit ${link.label}`}
                    aria-description="Use the arrow keys to move this link."
                    sx={{ ...faceSx, touchAction: "none", userSelect: "none" }}
                  >
                    {face(link)}
                  </ButtonBase>
                  <Box
                    component="span"
                    sx={{
                      ...badgeSx,
                      right: 24,
                      pointerEvents: "none",
                      bgcolor: "primary.main",
                      color: "primary.contrastText",
                    }}
                  >
                    <EditOutlinedIcon sx={{ fontSize: 14 }} />
                  </Box>
                  <ButtonBase
                    aria-label={`Delete ${link.label}`}
                    onClick={() => onDelete(link)}
                    sx={{ ...badgeSx, right: 2, bgcolor: "error.main", color: "error.contrastText" }}
                  >
                    <DeleteOutlineIcon sx={{ fontSize: 14 }} />
                  </ButtonBase>
                </>
              ) : (
                <ButtonBase component="a" href={link.url} sx={faceSx} title={link.label} aria-label={link.label}>
                  {face(link)}
                </ButtonBase>
              )}
            </Box>
          ) : (
            <Box
              key={slot}
              data-link="empty"
              data-slot={slot}
              sx={{
                ...tileSx,
                borderColor: "transparent",
                bgcolor: "action.selected",
                ...(customizing && { pointerEvents: "auto" }),
                ...((over === slot || adding === slot) && markedSx),
              }}
            >
              {customizing && (
                <ButtonBase onClick={() => onAdd(slot)} aria-label={`Add link in ${boxName(slot)}`} sx={faceSx}>
                  <AddIcon fontSize="small" />
                </ButtonBase>
              )}
            </Box>
          );
        })}
      </Box>
      {drag && <Box ref={ghost} aria-hidden="true" sx={{ ...ghostSx, ...markedSx, borderRadius }} />}
      {editing && (
        <Box
          role="status"
          sx={{ position: "absolute", width: "1px", height: "1px", overflow: "hidden", clipPath: "inset(50%)" }}
        >
          {announcement}
        </Box>
      )}
    </>
  );
}
