import { useState } from "react";
import { Box, Button, ButtonBase, Stack, Typography } from "@mui/material";
import {
  CENTER_REGIONS,
  MAX_REGION_PADDING,
  REGION_ALIGNMENTS,
  REGION_HEIGHT_SHARES,
  REGION_PADDING_STEP,
  WIDGET_REGIONS,
  regionStyle,
  withRegionStyle,
  type RegionStyle,
  type WidgetRegion,
  type XenStartConfig,
} from "@shared/xenstart";
import { placedWidgets } from "@shared/xenstartEdit";
import type { EditXenStart } from "../../../../hooks/xenstart/useXenStartEditor";
import { RADIUS } from "../../../../theme";
import { regionNames, WIDGETS } from "../labels";
import { desktopGrid, regionSizing } from "../regionLayout";
import { Group, SelectField, SliderField } from "./fields";
import { MoveButtons } from "./WidgetSettings";

const alignmentLabels = { start: "Top", center: "Middle", end: "Bottom" };
const heightLabels = {
  auto: "Only what its widgets need",
  1: "Its share of the page",
  2: "Twice its share",
  3: "Three times its share",
  4: "Four times its share",
};

interface Props {
  config: XenStartConfig;
  edit: EditXenStart;
}

/** On a phone the regions stack, so all there is to choose is the order. */
export function WidgetOrder({ config, edit }: Props) {
  return (
    <Group title="Order on the page">
      <Stack component="ol" spacing={1} sx={{ m: 0, p: 0, listStyle: "none" }}>
        {placedWidgets(config.layout).map((widget) => (
          <Stack
            key={widget}
            component="li"
            direction="row"
            alignItems="center"
            sx={{ border: "1px solid", borderColor: "divider", borderRadius: RADIUS.lg, pl: 1.5 }}
          >
            <Typography variant="body2" sx={{ flex: 1 }}>
              {WIDGETS[widget].name}
            </Typography>
            <MoveButtons widget={widget} config={config} edit={edit} />
          </Stack>
        ))}
      </Stack>
    </Group>
  );
}

export default function LayoutSettings({ config, edit }: Props) {
  const [selected, setSelected] = useState<WidgetRegion>("center");
  const styles = config.regionStyles;
  const style = regionStyle(selected, styles);
  const apply = (change: RegionStyle) =>
    edit(
      (latest) => ({
        ...latest,
        regionStyles: withRegionStyle(latest.regionStyles, selected, {
          ...regionStyle(selected, latest.regionStyles),
          ...change,
        }),
      }),
      { key: `region-${selected}-${Object.keys(change).join()}` },
    );

  return (
    <Stack spacing={2}>
      <Typography variant="body2" color="text.secondary">
        Choose an area of the page to change its size and where its widgets sit. On phones the areas stack instead.
      </Typography>
      <Box
        role="group"
        aria-label="Areas of the page"
        sx={{ display: "grid", ...desktopGrid(styles), height: 160, gap: 0.5 }}
      >
        {WIDGET_REGIONS.map((region) => {
          const { justifyContent, paddingTop } = regionSizing(region, styles);
          return (
            <ButtonBase
              key={region}
              aria-pressed={selected === region}
              onClick={() => setSelected(region)}
              sx={{
                gridArea: region,
                flexDirection: "column",
                minWidth: 0,
                justifyContent,
                pt: `${paddingTop / 8}px`,
                border: "1px solid",
                borderColor: selected === region ? "primary.main" : "divider",
                borderRadius: RADIUS.md,
                color: selected === region ? "primary.main" : "text.secondary",
                bgcolor: selected === region ? "action.selected" : "background.paper",
                "&:hover": { bgcolor: "action.hover" },
                "&.Mui-focusVisible": { outline: "2px solid", outlineColor: "primary.main" },
              }}
            >
              <Typography variant="caption">{regionNames[region]}</Typography>
            </ButtonBase>
          );
        })}
      </Box>
      <Group title={`${regionNames[selected]} area`}>
        {(CENTER_REGIONS as readonly WidgetRegion[]).includes(selected) && (
          <SelectField
            label="Height"
            value={style.height ?? "auto"}
            options={["auto", ...REGION_HEIGHT_SHARES] as const}
            labels={heightLabels}
            helperText="The top, center and bottom areas share the height of the page."
            onChange={(height) => apply({ height: height === "auto" ? null : height })}
          />
        )}
        <SelectField
          label="Place widgets at the"
          value={style.alignment}
          options={REGION_ALIGNMENTS}
          labels={alignmentLabels}
          onChange={(alignment) => apply({ alignment })}
        />
        <SliderField
          label="Space above"
          unit="px"
          value={style.paddingTop}
          max={MAX_REGION_PADDING}
          step={REGION_PADDING_STEP}
          onChange={(paddingTop) => apply({ paddingTop })}
        />
      </Group>
      <Stack direction="row" justifyContent="space-between" gap={1} flexWrap="wrap">
        <Button
          disabled={!styles[selected]}
          onClick={() =>
            edit((latest) => ({ ...latest, regionStyles: withRegionStyle(latest.regionStyles, selected, {}) }))
          }
        >
          Reset this area
        </Button>
        <Button
          disabled={!Object.keys(styles).length}
          onClick={() => edit((latest) => ({ ...latest, regionStyles: {} }))}
        >
          Reset layout
        </Button>
      </Stack>
    </Stack>
  );
}
