import { useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Box, Button, ButtonBase, Typography } from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import LinkIcon from "@mui/icons-material/Link";
import {
  blankSpots,
  fallbackIconUrl,
  parseQuickLinkUrl,
  type QuickLink,
  type TileSize,
  type WidgetOf,
} from "@shared/xenstart";
import EmptyState from "../../../../components/ui/EmptyState";
import { RADIUS } from "../../../../theme";
import { CARD_BLUR, tileRadii } from "../pageStyle";
import { ghostSx, useDrag } from "../useDrag";
import WidgetTitle from "../widgets/WidgetTitle";
import LinkIconImage from "./LinkIconImage";

/** A place among this group's links, or another group. */
type Target = { index: number } | { group: string };

interface Props {
  group: WidgetOf<"links">;
  /** Its links can be changed: the group is selected in edit mode. */
  editing: boolean;
  /** Show the spots that are still blank: the page is in edit mode. */
  showBlanks: boolean;
  /** A link is being added, to the first blank spot. */
  adding: boolean;
  /** The link whose settings are open. */
  selected?: string;
  onAdd: () => void;
  onEdit: (link: QuickLink, byKeyboard: boolean) => void;
  onMove: (id: string, groupId: string, index?: number) => void;
  /** The other group a link is being dragged over. */
  onReceiver: (groupId?: string) => void;
}

const tileWidths: Record<TileSize, number> = { small: 68, medium: 88, large: 120 };
const iconWidths: Record<TileSize, number> = { small: 24, medium: 30, large: 38 };
const GAP = 8;
/** Any smaller and a link is hard to tap. */
const MIN_TILE = 48;

export default function QuickLinks({
  group,
  editing,
  showBlanks,
  adding,
  selected,
  onAdd,
  onEdit,
  onMove,
  onReceiver,
}: Props) {
  const { items, columns, tileSize, labels, shape } = group;
  const grid = useRef<HTMLDivElement>(null);
  const [announcement, setAnnouncement] = useState("");
  const { drag, handleProps, ghost } = useDrag<Target>({
    targetAt: (x, y, dragged) => {
      const under = document.elementFromPoint(x, y);
      const tile = under?.closest<HTMLElement>("[data-link]");
      const other = under?.closest<HTMLElement>("[data-links]")?.dataset.widget;
      let target: Target | undefined;
      if (tile && grid.current?.contains(tile)) {
        const index = items.findIndex(({ id }) => id === tile.dataset.link);
        if (index < 0) target = { index: items.length };
        else if (items[index].id !== dragged) target = { index };
      } else if (other && other !== group.id) target = { group: other };
      onReceiver(target && "group" in target ? target.group : undefined);
      return target;
    },
    onDrop: (id, target) => {
      onReceiver(undefined);
      if ("group" in target) onMove(id, target.group);
      else onMove(id, group.id, target.index);
    },
  });
  const moveByKey = (event: KeyboardEvent, id: string, index: number) => {
    if (!grid.current) return;
    const perRow = getComputedStyle(grid.current).gridTemplateColumns.split(" ").length;
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -perRow, ArrowDown: perRow }[event.key];
    if (!step) return;
    event.preventDefault();
    if (index + step < 0 || index + step >= items.length) return;
    onMove(id, group.id, index + step);
    setAnnouncement(`Moved to place ${index + step + 1} of ${items.length}.`);
  };

  if (!items.length && !showBlanks)
    return (
      <>
        <WidgetTitle title={group.title} />
        <EmptyState
          icon={<LinkIcon />}
          title="No quick links yet"
          description="Keep the sites you open most one click away."
          action={
            <Button variant="contained" startIcon={<AddIcon />} onClick={onAdd}>
              Add your first link
            </Button>
          }
          sx={{ py: 3 }}
        />
      </>
    );

  const width = tileWidths[tileSize];
  // A row that isn't full is centered, unless its blank spots show.
  const perRow = showBlanks ? columns : Math.min(columns, items.length);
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
    border: "1px solid",
    borderColor: "divider",
    borderRadius,
    bgcolor: "background.paper",
    color: "text.primary",
    backdropFilter: CARD_BLUR,
  } as const;
  const markedSx = { outline: "2px solid", outlineColor: "primary.main" } as const;

  const face = (link: QuickLink): ReactNode => {
    const icon =
      parseQuickLinkUrl(link.iconUrl ?? "")?.href ??
      (parseQuickLinkUrl(link.url) ? fallbackIconUrl(link.url) : undefined);
    return (
      <>
        <LinkIconImage key={icon} url={icon} size={iconWidths[tileSize]} />
        {labels && (
          <Typography variant="caption" sx={{ maxWidth: "100%" }} noWrap>
            {link.label}
          </Typography>
        )}
      </>
    );
  };
  const over = drag?.target && "index" in drag.target ? drag.target.index : undefined;

  return (
    <>
      <WidgetTitle title={group.title} />
      <Box
        ref={grid}
        sx={{
          display: "grid",
          // Tiles shrink before a row breaks up.
          gridTemplateColumns: `repeat(auto-fill, minmax(max(${MIN_TILE}px, calc((100% - ${(perRow - 1) * GAP}px) / ${perRow} - 0.1px)), 1fr))`,
          gap: `${GAP}px`,
          maxWidth: perRow * (width + GAP) - GAP,
          mx: "auto",
        }}
      >
        {items.map((link, index) => (
          <Box
            key={link.id}
            data-link={link.id}
            sx={{
              ...tileSx,
              ...((over === index || (editing && selected === link.id)) && markedSx),
              ...(drag?.id === link.id && { opacity: 0.4 }),
              ...(editing && { pointerEvents: "auto" }),
            }}
          >
            {editing ? (
              <ButtonBase
                {...handleProps(link.id, { touch: true, copy: (handle) => handle.parentElement })}
                disableRipple
                onClick={(event) => onEdit(link, event.detail === 0)}
                onKeyDown={(event) => moveByKey(event, link.id, index)}
                aria-label={`Edit ${link.label}`}
                aria-description="Use the arrow keys to move this link."
                sx={{ ...faceSx, touchAction: "none", userSelect: "none" }}
              >
                {face(link)}
                <Box
                  component="span"
                  sx={{
                    position: "absolute",
                    top: 4,
                    right: 4,
                    display: "grid",
                    placeItems: "center",
                    width: 20,
                    height: 20,
                    borderRadius: RADIUS.sm,
                    bgcolor: "primary.main",
                    color: "primary.contrastText",
                  }}
                >
                  <EditOutlinedIcon sx={{ fontSize: 14 }} />
                </Box>
              </ButtonBase>
            ) : (
              <ButtonBase component="a" href={link.url} sx={faceSx} title={link.label} aria-label={link.label}>
                {face(link)}
              </ButtonBase>
            )}
          </Box>
        ))}
        {Array.from({ length: showBlanks ? blankSpots(group) : 0 }, (_, blank) => (
          <Box
            key={blank}
            data-link="blank"
            sx={{
              ...tileSx,
              borderStyle: "dashed",
              borderColor: "text.secondary",
              pointerEvents: "auto",
              // Links keep together, so the next one goes in the first blank spot.
              ...(blank === 0 && (adding || over === items.length) && markedSx),
            }}
          >
            <ButtonBase onClick={onAdd} aria-label="Add link" sx={faceSx}>
              <AddIcon fontSize="small" />
            </ButtonBase>
          </Box>
        ))}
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
