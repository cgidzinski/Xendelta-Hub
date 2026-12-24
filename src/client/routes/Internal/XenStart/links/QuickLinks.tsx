import { useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Box, Button, ButtonBase, Typography } from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import DragIndicatorIcon from "@mui/icons-material/DragIndicator";
import LinkIcon from "@mui/icons-material/Link";
import {
  fallbackIconUrl,
  parseQuickLinkUrl,
  quickLinkSlots,
  type QuickLink,
  type WidgetSize,
  type XenStartConfig,
} from "@shared/xenstart";
import type { XenStartStyle } from "@shared/xenstartStyle";
import EmptyState from "../../../../components/ui/EmptyState";
import { CARD_BLUR, tileRadii } from "../pageStyle";
import { ghostSx, useDrag } from "../useDrag";
import LinkIconImage from "./LinkIconImage";

export function quickLinkColumns(columns: number) {
  return { xs: Math.min(columns, 3), sm: Math.min(columns, 4), md: columns };
}

interface Props {
  links: XenStartConfig["links"];
  tiles: XenStartStyle["tiles"];
  compact?: boolean;
  editing: boolean;
  onEdit: (link: QuickLink | null, slot: number) => void;
  onMove: (id: string, slot: number) => void;
}

const tileWidths: Record<WidgetSize, number> = { small: 64, medium: 88, large: 120 };
const iconWidths: Record<WidgetSize, number> = { small: 24, medium: 30, large: 38 };

export default function QuickLinks({ links, tiles, compact, editing, onEdit, onMove }: Props) {
  const { rows, columns, tileSize: size } = links;
  const slots = quickLinkSlots(links.items).slice(0, rows * columns);
  // Outside Customize, gaps between links keep their place but nothing is drawn after the last one.
  const visible = editing ? slots : slots.slice(0, slots.findLastIndex(Boolean) + 1);
  const grid = useRef<HTMLDivElement>(null);
  const [announcement, setAnnouncement] = useState("");
  const move = (id: string, slot: number) => {
    onMove(id, slot);
    setAnnouncement(`Moved to spot ${slot + 1} of ${slots.length}.`);
  };
  const { drag, handleProps, isClick } = useDrag<number>({
    targetAt: (x, y) => {
      const tile = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-link-slot]");
      return tile && grid.current?.contains(tile) ? Number(tile.dataset.linkSlot) : undefined;
    },
    onDrop: (id, slot) => slots[slot]?.id !== id && move(id, slot),
  });
  const moveByKey = (event: KeyboardEvent, id: string, slot: number) => {
    if (!grid.current) return;
    const perRow = getComputedStyle(grid.current).gridTemplateColumns.split(" ").length;
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -perRow, ArrowDown: perRow }[event.key];
    if (!step) return;
    event.preventDefault();
    if (slots.length > slot + step && slot + step >= 0) move(id, slot + step);
  };

  if (!visible.length)
    return (
      <EmptyState
        icon={<LinkIcon />}
        title="No quick links yet"
        description="Keep the sites you open most one click away."
        action={
          <Button variant="contained" startIcon={<AddIcon />} onClick={() => onEdit(null, 0)}>
            Add your first link
          </Button>
        }
        sx={{ py: 3 }}
      />
    );

  const borderRadius = tileRadii[tiles.shape];
  const faceSx = {
    width: "100%",
    height: "100%",
    display: "flex",
    flexDirection: "column",
    gap: 0.65,
    // A circle is narrower where the label is.
    px: tiles.shape === "circle" ? 1.5 : 0.75,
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
  } as const;
  const cardSx = { ...tileSx, bgcolor: "background.paper", color: "text.primary", backdropFilter: CARD_BLUR } as const;

  const face = (link: QuickLink): ReactNode => {
    const icon =
      parseQuickLinkUrl(link.iconUrl ?? "")?.href ??
      (parseQuickLinkUrl(link.url) ? fallbackIconUrl(link.url) : undefined);
    return (
      <>
        <LinkIconImage key={icon} url={icon} size={iconWidths[size]} />
        {tiles.labels && (
          <Typography variant="caption" sx={{ maxWidth: "100%" }} noWrap>
            {link.label}
          </Typography>
        )}
      </>
    );
  };
  const dragged = drag && slots.find((link) => link?.id === drag.id);

  return (
    <>
      <Box
        ref={grid}
        sx={{
          display: "grid",
          justifyContent: "center",
          gridTemplateColumns: Object.fromEntries(
            Object.entries(quickLinkColumns(columns)).map(([breakpoint, count]) => [
              breakpoint,
              `repeat(${compact ? Math.min(count, 2) : count}, minmax(0, ${tileWidths[size]}px))`,
            ]),
          ),
          gap: 1,
        }}
      >
        {visible.map((link, slot) => {
          const over = drag?.target === slot;
          if (!link)
            return editing ? (
              <ButtonBase
                key={slot}
                data-link-slot={slot}
                aria-label={`Add link to spot ${slot + 1}`}
                onClick={() => onEdit(null, slot)}
                sx={{
                  ...faceSx,
                  ...tileSx,
                  height: "auto",
                  borderStyle: "dashed",
                  borderColor: over ? "primary.main" : "currentColor",
                  bgcolor: over ? "action.selected" : undefined,
                }}
              >
                <AddIcon fontSize="small" />
              </ButtonBase>
            ) : (
              <Box key={slot} aria-hidden="true" />
            );
          return (
            <Box
              key={link.id}
              data-link-slot={slot}
              sx={{
                ...cardSx,
                ...(over && { borderColor: "primary.main" }),
                ...(dragged === link && { opacity: 0.4 }),
              }}
            >
              {editing ? (
                <ButtonBase
                  {...handleProps(link.id)}
                  sx={{
                    ...faceSx,
                    touchAction: "none",
                    userSelect: "none",
                    cursor: "grab",
                    "&:active": { cursor: "grabbing" },
                  }}
                  disableRipple
                  onClick={(event) => isClick(event) && onEdit(link, slot)}
                  onKeyDown={(event) => moveByKey(event, link.id, slot)}
                  aria-label={`Edit ${link.label}`}
                  aria-description="Use the arrow keys to move this link."
                >
                  {face(link)}
                </ButtonBase>
              ) : (
                <ButtonBase component="a" href={link.url} sx={faceSx} title={link.label} aria-label={link.label}>
                  {face(link)}
                </ButtonBase>
              )}
              {editing && (
                <Box
                  component="span"
                  aria-hidden="true"
                  sx={{
                    display: "grid",
                    placeItems: "center",
                    position: "absolute",
                    top: 0,
                    right: 0,
                    width: 28,
                    height: 24,
                    color: "text.secondary",
                    pointerEvents: "none",
                  }}
                >
                  <DragIndicatorIcon fontSize="small" />
                </Box>
              )}
            </Box>
          );
        })}
      </Box>
      {dragged && (
        <Box
          aria-hidden="true"
          sx={{ ...cardSx, ...ghostSx(drag), width: tileWidths[size], borderColor: "primary.main" }}
        >
          <Box sx={{ ...faceSx, alignItems: "center", justifyContent: "center" }}>{face(dragged)}</Box>
        </Box>
      )}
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
