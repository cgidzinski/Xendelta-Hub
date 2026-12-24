import { useRef, type ReactNode } from "react";
import { Box, ButtonBase, IconButton, Stack, Typography } from "@mui/material";
import DragIndicatorIcon from "@mui/icons-material/DragIndicator";
import RemoveCircleOutlineIcon from "@mui/icons-material/RemoveCircleOutline";
import {
  WIDGET_REGIONS,
  type RegionStyles,
  type WidgetLayout,
  type WidgetRegion,
  type WidgetType,
} from "@shared/xenstart";
import { RADIUS } from "../../../../theme";
import { regionNames, WIDGETS } from "../labels";
import { desktopGrid, regionSizing } from "../regionLayout";
import { ghostSx, useDrag } from "../useDrag";

interface Place {
  region: WidgetRegion;
  /** Among the region's other widgets. */
  index: number;
}

interface Props {
  layout: WidgetLayout;
  styles: RegionStyles;
  editing: boolean;
  selected?: WidgetType;
  onSelect: (widget: WidgetType) => void;
  onMove: (widget: WidgetType, region: WidgetRegion, index: number) => void;
  onRemove: (widget: WidgetType) => void;
  renderWidget: (widget: WidgetType, region: WidgetRegion) => ReactNode;
}

const DropLine = () => (
  <Box aria-hidden="true" sx={{ height: 4, borderRadius: RADIUS.pill, bgcolor: "primary.main" }} />
);

export default function WidgetBoard({
  layout,
  styles,
  editing,
  selected,
  onSelect,
  onMove,
  onRemove,
  renderWidget,
}: Props) {
  const board = useRef<HTMLDivElement>(null);
  const { drag, handleProps } = useDrag<Place>({
    targetAt: (x, y, dragged) => {
      const area = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-region]");
      if (!area || !board.current?.contains(area)) return undefined;
      const others = [...area.querySelectorAll<HTMLElement>("[data-widget]")].filter(
        (element) => element.dataset.widget !== dragged,
      );
      const after = others.findIndex((element) => {
        const { top, height } = element.getBoundingClientRect();
        return y < top + height / 2;
      });
      return { region: area.dataset.region as WidgetRegion, index: after < 0 ? others.length : after };
    },
    onDrop: (id, { region, index }) => onMove(id as WidgetType, region, index),
  });

  return (
    <Box
      ref={board}
      sx={(theme) => ({
        display: "grid",
        alignItems: "start",
        gap: { xs: 2, md: 2.5 },
        gridTemplateColumns: "minmax(0, 1fr)",
        [theme.breakpoints.up("md")]: { ...desktopGrid(styles), flexGrow: 1 },
      })}
    >
      {WIDGET_REGIONS.map((region) => {
        const { paddingTop, justifyContent } = regionSizing(region, styles);
        const widgets = layout[region];
        if (!editing && !widgets.length) return null;
        const drop = drag?.target?.region === region ? drag.target.index : undefined;
        const others = widgets.filter((widget) => widget !== drag?.id);
        return (
          <Stack
            key={region}
            component="section"
            data-region={region}
            aria-label={`${regionNames[region]} widgets`}
            spacing={2}
            useFlexGap
            sx={{
              minWidth: 0,
              gridArea: { md: region },
              alignSelf: { md: "stretch" },
              justifyContent: { md: justifyContent },
              pt: { md: `${paddingTop}px` },
              ...(editing && {
                outline: "1px dashed",
                // These lines are on the page, not on a card, so they take the page's text color.
                outlineColor: drop === undefined ? "currentColor" : "primary.main",
                outlineOffset: 6,
                borderRadius: RADIUS.lg,
                minHeight: 76,
              }),
            }}
          >
            {editing && (
              <Typography variant="overline" sx={{ lineHeight: 1.5 }}>
                {regionNames[region]}
              </Typography>
            )}
            {widgets.map((widget) => {
              const { name } = WIDGETS[widget];
              return (
                <Box key={widget} data-widget={widget} sx={{ minWidth: 0, "&:empty": { display: "none" } }}>
                  {drop !== undefined && others[drop] === widget && <DropLine />}
                  {editing && (
                    <Stack
                      direction="row"
                      alignItems="center"
                      sx={{
                        mb: 1,
                        bgcolor: selected === widget ? "action.selected" : undefined,
                        border: "1px solid",
                        borderColor: selected === widget ? "primary.main" : "currentColor",
                        borderRadius: RADIUS.md,
                      }}
                    >
                      <Box
                        {...handleProps(widget)}
                        title={`Drag to move ${name}`}
                        sx={{ display: "flex", p: 0.75, cursor: "grab", touchAction: "none" }}
                      >
                        <DragIndicatorIcon fontSize="small" />
                      </Box>
                      <ButtonBase
                        aria-pressed={selected === widget}
                        onClick={() => onSelect(widget)}
                        sx={{ flex: 1, minWidth: 0, minHeight: 36, justifyContent: "flex-start" }}
                      >
                        <Typography variant="subtitle2" noWrap>
                          {name}
                        </Typography>
                      </ButtonBase>
                      <IconButton
                        size="small"
                        color="inherit"
                        aria-label={`Remove ${name} widget`}
                        onClick={() => onRemove(widget)}
                      >
                        <RemoveCircleOutlineIcon fontSize="small" />
                      </IconButton>
                    </Stack>
                  )}
                  {editing ? (
                    // Links are arranged on the page itself. The rest can't be used by accident while customizing.
                    <Box inert={widget !== "links"} sx={{ opacity: drag?.id === widget ? 0.4 : 1 }}>
                      {renderWidget(widget, region)}
                    </Box>
                  ) : (
                    renderWidget(widget, region)
                  )}
                </Box>
              );
            })}
            {drop !== undefined && drop >= others.length && <DropLine />}
          </Stack>
        );
      })}
      {drag && (
        <Box
          aria-hidden="true"
          sx={(theme) => ({
            ...ghostSx(drag),
            zIndex: theme.zIndex.tooltip,
            px: 2,
            py: 1,
            borderRadius: RADIUS.md,
            bgcolor: "primary.main",
            color: "primary.contrastText",
          })}
        >
          <Typography variant="subtitle2">{WIDGETS[drag.id as WidgetType].name}</Typography>
        </Box>
      )}
    </Box>
  );
}
