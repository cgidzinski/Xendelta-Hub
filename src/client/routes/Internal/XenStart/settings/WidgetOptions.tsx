import { Typography } from "@mui/material";
import {
  CLOCK_FORMATS,
  GRID_DIMENSION_LIMIT,
  quickLinkSlots,
  WIDGET_SIZES,
  type WidgetType,
  type XenStartConfig,
} from "@shared/xenstart";
import type { EditXenStart } from "../../../../hooks/xenstart/useXenStartEditor";
import { sizeLabels } from "../labels";
import { SelectField, SwitchField } from "./fields";
import SearchOptions from "./SearchOptions";

const dimensions = Array.from({ length: GRID_DIMENSION_LIMIT }, (_, index) => index + 1);
const formatLabels = { locale: "Same as this device", "12-hour": "12-hour", "24-hour": "24-hour" };

/** The options only this kind of widget has. */
export default function WidgetOptions({
  widget,
  config,
  edit,
}: {
  widget: WidgetType;
  config: XenStartConfig;
  edit: EditXenStart;
}) {
  if (widget === "search") return <SearchOptions search={config.search} edit={edit} />;

  if (widget === "clock") {
    const { clock } = config;
    const set = (patch: Partial<XenStartConfig["clock"]>) =>
      edit((latest) => ({ ...latest, clock: { ...latest.clock, ...patch } }));
    return (
      <>
        <SelectField
          label="Time format"
          value={clock.format}
          options={CLOCK_FORMATS}
          labels={formatLabels}
          onChange={(format) => set({ format })}
        />
        <SelectField
          label="Clock size"
          value={clock.size}
          options={WIDGET_SIZES}
          labels={sizeLabels}
          onChange={(size) => set({ size })}
        />
        <SwitchField label="Show seconds" checked={clock.seconds} onChange={(seconds) => set({ seconds })} />
        <SwitchField label="Show the date" checked={clock.date} onChange={(date) => set({ date })} />
      </>
    );
  }

  if (widget !== "links") return null;
  const { rows, columns, tileSize, items } = config.links;
  const hidden = quickLinkSlots(items)
    .slice(rows * columns)
    .filter(Boolean).length;
  const set = (patch: Partial<XenStartConfig["links"]>) =>
    edit((latest) => ({ ...latest, links: { ...latest.links, ...patch } }));
  return (
    <>
      <Typography variant="body2" color="text.secondary">
        On the page, choose an empty spot to add a link or a tile to edit it. Drag tiles to move them.
      </Typography>
      <SelectField label="Rows" value={rows} options={dimensions} onChange={(rows) => set({ rows })} />
      <SelectField label="Columns" value={columns} options={dimensions} onChange={(columns) => set({ columns })} />
      <SelectField
        label="Tile size"
        value={tileSize}
        options={WIDGET_SIZES}
        labels={sizeLabels}
        onChange={(tileSize) => set({ tileSize })}
      />
      {hidden > 0 && (
        <Typography variant="body2" color="text.secondary">
          {hidden === 1 ? "1 link doesn't" : `${hidden} links don't`} fit. Add rows or columns to see{" "}
          {hidden === 1 ? "it" : "them"} again.
        </Typography>
      )}
    </>
  );
}
