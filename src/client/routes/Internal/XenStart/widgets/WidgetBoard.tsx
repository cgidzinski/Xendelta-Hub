import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { alpha, Box, ButtonBase, Stack, Typography, useTheme } from "@mui/material";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import {
  fillsArea,
  SPACER_HEIGHT,
  WIDGET_REGIONS,
  type Widget,
  type WidgetLayout,
  type WidgetOf,
  type WidgetRegion,
  type XenStartConfig,
} from "@shared/xenstart";
import { findWidget } from "@shared/xenstartEdit";
import { RADIUS } from "../../../../theme";
import { regionNames, WIDGETS, widgetLabel } from "../labels";
import { tileAt } from "../links/tileAt";
import { SHEET_HEIGHT } from "../sidebarSize";
import { ghostSx } from "../useDrag";
import { newType, type WidgetDrag } from "./useWidgetDrag";

/** Lines and tints on the page itself, not on a card, so they are made from the page's own text color. */
const ink = (percent: number) => `color-mix(in srgb, currentColor ${percent}%, transparent)`;

/** The icons on a widget's top right corner. */
const cornerSx = {
  position: "absolute",
  top: -12,
  display: "grid",
  placeItems: "center",
  width: 26,
  height: 26,
  border: "1px solid",
  borderColor: "text.secondary",
  borderRadius: RADIUS.md,
  bgcolor: "background.default",
  color: "text.primary",
} as const;

interface Props {
  layout: WidgetLayout;
  spacing: XenStartConfig["spacing"];
  editing: boolean;
  /** The id of the widget whose settings are open. */
  selected?: string;
  /** The id of a widget that was just added, to bring into view. */
  added?: string;
  /** The id of the group a link is being dragged onto. */
  receiving?: string;
  drag: WidgetDrag;
  /** `emptySlot` is the empty box of a group of links that was clicked. */
  onSelect: (id: string, byKeyboard: boolean, emptySlot?: number) => void;
  onDelete: (id: string) => void;
  onResize: (spacer: WidgetOf<"spacer">, height: number) => void;
  renderWidget: (widget: Widget, region: WidgetRegion) => ReactNode;
}

function DropSlot({ name }: { name: string }) {
  return (
    <Box
      data-drop-slot
      sx={{
        display: "grid",
        placeItems: "center",
        flexShrink: 0,
        height: 56,
        px: 1,
        borderRadius: RADIUS.lg,
        bgcolor: "primary.main",
        color: "primary.contrastText",
      }}
    >
      <Typography variant="subtitle2">{name} goes here</Typography>
    </Box>
  );
}

/** Between the side areas and the middle, in the theme's spacing. */
const COLUMN_GAP = 2.5;

/** "%" is of the window's height, without the browser's bars that come and go on a phone. */
const cssHeight = ({ height, unit }: WidgetOf<"spacer">) => (unit === "%" ? `${height}svh` : height);

/** A spacer's bottom edge, to drag. Its height can be typed in the sidebar too. */
function ResizeEdge({ spacer, onResize }: { spacer: WidgetOf<"spacer">; onResize: (height: number) => void }) {
  const { height, unit } = spacer;
  const [from, setFrom] = useState<{ y: number; height: number }>();
  const move = ({ clientY }: PointerEvent) => {
    if (!from) return;
    const { min, max, step } = SPACER_HEIGHT[unit];
    const moved = (clientY - from.y) / (unit === "%" ? window.innerHeight / 100 : 1);
    const next = Math.round((from.height + moved) / step) * step;
    onResize(Math.min(max, Math.max(min, next)));
  };
  const stop = () => setFrom(undefined);
  return (
    <Box
      aria-hidden="true"
      data-resize
      onPointerDown={(event) => {
        event.stopPropagation();
        event.currentTarget.setPointerCapture(event.pointerId);
        setFrom({ y: event.clientY, height });
      }}
      onPointerMove={move}
      onPointerUp={stop}
      onPointerCancel={stop}
      sx={{
        position: "absolute",
        zIndex: 1,
        left: "25%",
        right: "25%",
        bottom: -11,
        height: 22,
        display: "grid",
        placeItems: "center",
        cursor: "ns-resize",
        touchAction: "none",
        "&::after": { content: '""', width: 44, height: 6, borderRadius: RADIUS.pill, bgcolor: "primary.main" },
      }}
    />
  );
}

export default function WidgetBoard({
  layout,
  spacing,
  editing,
  selected,
  added,
  receiving,
  drag: { drag, handleProps, ghost },
  onSelect,
  onDelete,
  onResize,
  renderWidget,
}: Props) {
  const theme = useTheme();
  const board = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (added) board.current?.querySelector(`[data-widget="${added}"]`)?.scrollIntoView({ block: "nearest" });
  }, [added]);
  // Opening a widget's settings can put the sheet over it on a phone.
  useEffect(() => {
    if (selected) board.current?.querySelector(`[data-widget="${selected}"]`)?.scrollIntoView({ block: "nearest" });
  }, [selected]);

  const dragged = drag && (newType(drag.id) ?? findWidget(layout, drag.id)?.widget.type);
  const gap = `${spacing.gap}px`;

  const editable = (widget: Widget, region: WidgetRegion) => {
    const { id, type } = widget;
    const active = selected === id;
    const spacer = type === "spacer";
    const fills = fillsArea(widget, region);
    const { name } = WIDGETS[type];
    /** Its links can be used on the page while it is selected. Nothing else can be used by accident. */
    const open = active && type === "links";
    return (
      <Box
        key={id}
        data-widget={id}
        data-links={type === "links" || undefined}
        sx={(theme) => ({
          position: "relative",
          minWidth: 0,
          scrollMarginTop: 80,
          scrollMarginBottom: { xs: `calc(${SHEET_HEIGHT} + 24px)`, md: 24 },
          display: drag?.id === id ? "none" : undefined,
          border: "1px solid",
          borderColor: ink(30),
          borderRadius: RADIUS.lg,
          bgcolor: ink(6),
          p: spacer ? 0 : 1.5,
          ...(spacer && {
            display: drag?.id === id ? "none" : "grid",
            placeItems: "center",
            borderStyle: "dashed",
            backgroundImage: `repeating-linear-gradient(135deg, ${ink(12)} 0 1px, transparent 1px 8px)`,
            // Small ones are drawn a little taller, to be able to grab them.
            minHeight: 28,
            ...(fills ? { flex: "1 1 0" } : { flexShrink: 0, height: cssHeight(widget) }),
          }),
          "&:hover": { borderColor: "primary.main" },
          ...((active || receiving === id) && {
            borderColor: "primary.main",
            boxShadow: `inset 0 0 0 1px ${theme.palette.primary.main}`,
          }),
          ...(added === id && {
            "@keyframes xenstart-added": { from: { outlineColor: theme.palette.primary.main } },
            outline: "4px solid transparent",
            animation: "xenstart-added 900ms",
          }),
        })}
      >
        {spacer ? (
          <Typography
            variant="caption"
            sx={{ px: 1, borderRadius: RADIUS.sm, bgcolor: "background.default", color: "text.primary" }}
          >
            {fills
              ? "Fills the space"
              : widget.unit === "%"
                ? `${widget.height}% of the window`
                : `${widget.height} px`}
          </Typography>
        ) : (
          <Box
            inert={!open}
            sx={{
              ...(open && { position: "relative", zIndex: 1, pointerEvents: "none" }),
              "&:empty::before": { content: JSON.stringify(`${name}: nothing to show right now`) },
            }}
          >
            {renderWidget(widget, region)}
          </Box>
        )}
        <ButtonBase
          {...handleProps(id, { touch: active, copy: (handle) => handle.closest("[data-widget]") })}
          data-edit={id}
          disableRipple
          aria-label={`Edit ${widgetLabel(widget)}`}
          aria-pressed={active}
          onClick={({ detail, clientX, clientY, currentTarget }) => {
            const tile = detail > 0 ? tileAt(currentTarget.parentElement!, clientX, clientY) : undefined;
            onSelect(id, detail === 0, tile?.link === "empty" ? tile.slot : undefined);
          }}
          sx={{
            position: "absolute",
            inset: 0,
            borderRadius: "inherit",
            cursor: "pointer",
            touchAction: active ? "none" : undefined,
            "&.Mui-focusVisible": { outline: "2px solid", outlineColor: "primary.main", outlineOffset: 2 },
          }}
        >
          {!active && (
            <Box
              component="span"
              sx={{
                ...cornerSx,
                right: 18,
                "[data-widget]:hover > button > &": {
                  bgcolor: "primary.main",
                  borderColor: "primary.main",
                  color: "primary.contrastText",
                },
              }}
            >
              <EditOutlinedIcon sx={{ fontSize: 16 }} />
            </Box>
          )}
        </ButtonBase>
        <ButtonBase
          data-delete={id}
          aria-label={`Delete ${widgetLabel(widget)}`}
          onClick={() => onDelete(id)}
          sx={{
            ...cornerSx,
            right: -12,
            zIndex: 1,
            "&:hover, &.Mui-focusVisible": {
              bgcolor: "error.main",
              borderColor: "error.main",
              color: "error.contrastText",
            },
          }}
        >
          <DeleteOutlineIcon sx={{ fontSize: 16 }} />
        </ButtonBase>
        {active && spacer && !fills && <ResizeEdge spacer={widget} onResize={(height) => onResize(widget, height)} />}
      </Box>
    );
  };

  /**
   * A stretched search box also takes the side areas that are empty. A side is half as wide as the middle (see the
   * grid's columns), plus the gap between them.
   */
  const stretch = (widget: Widget, region: WidgetRegion) => {
    if (widget.type !== "search" || !widget.wide || region === "left" || region === "right") return undefined;
    const side = `calc(-50% - ${theme.spacing(COLUMN_GAP)})`;
    return { ml: { md: layout.left.length ? 0 : side }, mr: { md: layout.right.length ? 0 : side } };
  };

  const shown = (widget: Widget, region: WidgetRegion) =>
    widget.type === "spacer" ? (
      <Box
        key={widget.id}
        aria-hidden="true"
        sx={fillsArea(widget, region) ? { flex: "1 1 0" } : { flexShrink: 0, height: cssHeight(widget) }}
      />
    ) : (
      <Box key={widget.id} sx={{ minWidth: 0, "&:empty": { display: "none" }, ...stretch(widget, region) }}>
        {renderWidget(widget, region)}
      </Box>
    );

  return (
    <Box
      ref={board}
      sx={{
        display: "grid",
        flexGrow: { md: 1 },
        alignItems: "stretch",
        rowGap: editing ? 1.5 : gap,
        columnGap: editing ? 1.5 : COLUMN_GAP,
        gridTemplateColumns: { xs: "minmax(0, 1fr)", md: "minmax(0, 1fr) minmax(0, 2fr) minmax(0, 1fr)" },
        gridTemplateAreas: { md: '"left top right" "left center right" "left bottom right"' },
        gridTemplateRows: { md: "auto 1fr auto" },
      }}
    >
      {WIDGET_REGIONS.map((region) => {
        const widgets = layout[region];
        if (!editing && !widgets.length) return null;
        const over = drag?.target?.region === region;
        const items = widgets.map((widget) => (editing ? editable(widget, region) : shown(widget, region)));
        if (over && drag?.target && dragged) {
          // The target counts the other widgets; the dragged one is still in the list, only hidden.
          const own = widgets.findIndex(({ id }) => id === drag.id);
          const { index } = drag.target;
          items.splice(
            own >= 0 && own < index ? index + 1 : index,
            0,
            <DropSlot key="slot" name={WIDGETS[dragged].name} />,
          );
        }
        return (
          <Stack
            key={region}
            component="section"
            data-region={region}
            aria-label={`${regionNames[region]} widgets`}
            sx={(theme) => ({
              minWidth: 0,
              gridArea: { md: region },
              gap,
              ...(editing && {
                minHeight: 96,
                gap: `max(${gap}, 14px)`,
                p: 1.75,
                border: "1px dashed",
                borderColor: ink(50),
                transition: "background-color 120ms",
              }),
              ...(drag && {
                borderColor: "primary.main",
                bgcolor: alpha(theme.palette.primary.main, over ? 0.3 : 0.12),
              }),
            })}
          >
            {items}
            {editing && !items.length && (
              <Typography variant="subtitle2" sx={{ m: "auto" }}>
                {regionNames[region]}
              </Typography>
            )}
          </Stack>
        );
      })}
      {drag && dragged && (
        <Box
          ref={ghost}
          aria-hidden="true"
          sx={{
            ...ghostSx,
            borderRadius: RADIUS.lg,
            bgcolor: "background.default",
            boxShadow: 6,
            "& [data-edit], & [data-delete]": { display: "none" },
          }}
        >
          {newType(drag.id) && (
            <Typography
              variant="subtitle2"
              sx={{ px: 2, py: 1.25, border: "2px solid", borderColor: "primary.main", borderRadius: "inherit" }}
            >
              {WIDGETS[dragged].name}
            </Typography>
          )}
        </Box>
      )}
    </Box>
  );
}
