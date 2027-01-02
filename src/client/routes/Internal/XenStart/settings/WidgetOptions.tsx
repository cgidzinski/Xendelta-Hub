import { useMemo } from "react";
import { Autocomplete, Stack, TextField, ToggleButton, ToggleButtonGroup, Typography } from "@mui/material";
import {
  canFill,
  CLOCK_FORMATS,
  CLOCK_SIZE,
  linkRows,
  MAX_LINK_COLUMNS,
  MAX_LINK_ROWS,
  MAX_TITLE,
  SPACER_HEIGHT,
  SPACER_UNITS,
  TILE_SIZES,
  type SpacerUnit,
  type Widget,
  type WidgetOf,
  type WidgetRegion,
  type XenStartConfig,
} from "@shared/xenstart";
import { editWidget, resizeLinks } from "@shared/xenstartEdit";
import { CLOCK_FONTS, CLOCK_WEIGHTS, TILE_SHAPES } from "@shared/xenstartStyle";
import type { EditXenStart } from "../../../../hooks/xenstart/useXenStartEditor";
import { fontLabels, regionNames } from "../labels";
import { LiveTextField, NumberField, SelectField, SliderField, StepperField, SwitchField } from "./fields";
import SearchOptions from "./SearchOptions";

const formatLabels = { locale: "Same as this device", "12-hour": "12-hour", "24-hour": "24-hour" };
const weightLabels = { 300: "Light", 400: "Regular", 500: "Medium", 700: "Bold" };
const sizeLabels = { small: "Small (icon only)", medium: "Medium", large: "Large" };
const shapeLabels = { rounded: "Like the cards", square: "Square", circle: "Circle" };

/** Changes some of a widget's settings. Only what changes with every step of a slider or key needs a `key`. */
const setter =
  <T extends Widget>(widget: T, edit: EditXenStart) =>
  (patch: Partial<Omit<T, "id" | "type">>) =>
    edit((config) => editWidget(config, widget, patch), { key: `${widget.id}-${Object.keys(patch).join()}` });

/** About the same height in the other unit, in this window. */
function converted({ height }: WidgetOf<"spacer">, unit: SpacerUnit) {
  const { min, max } = SPACER_HEIGHT[unit];
  const percent = window.innerHeight / 100;
  return Math.min(max, Math.max(min, Math.round(unit === "%" ? height / percent : height * percent)));
}

function SpacerOptions({
  spacer,
  region,
  edit,
}: {
  spacer: WidgetOf<"spacer">;
  region: WidgetRegion;
  edit: EditXenStart;
}) {
  const set = setter(spacer, edit);
  const fills = canFill(region);
  const limits = SPACER_HEIGHT[spacer.unit];
  return (
    <>
      {fills ? (
        <SwitchField label="Fill the space that is left" checked={spacer.fill} onChange={(fill) => set({ fill })} />
      ) : (
        <Typography variant="body2" color="text.secondary">
          {regionNames[region]} is only as tall as what is in it. A spacer can fill the space that is left in Left,
          Center and Right.
        </Typography>
      )}
      {!(fills && spacer.fill) && (
        <Stack direction="row" spacing={1} alignItems="flex-start">
          <NumberField
            label="Height"
            value={spacer.height}
            min={limits.min}
            max={limits.max}
            helperText={spacer.unit === "%" ? "Percent of the window's height" : undefined}
            onChange={(height) => set({ height })}
          />
          <ToggleButtonGroup
            exclusive
            size="small"
            aria-label="Unit"
            value={spacer.unit}
            onChange={(_, unit: SpacerUnit | null) => unit && set({ unit, height: converted(spacer, unit) })}
          >
            {SPACER_UNITS.map((unit) => (
              <ToggleButton key={unit} value={unit} sx={{ width: 44, height: 40, textTransform: "none" }}>
                {unit}
              </ToggleButton>
            ))}
          </ToggleButtonGroup>
        </Stack>
      )}
    </>
  );
}

const zoneName = (zone: string) => zone.replaceAll("_", " ");

function ClockOptions({ clock, edit }: { clock: WidgetOf<"clock">; edit: EditXenStart }) {
  const set = setter(clock, edit);
  const zones = useMemo(() => [...new Set(["UTC", ...Intl.supportedValuesOf("timeZone")])], []);
  return (
    <>
      <Autocomplete
        size="small"
        options={zones}
        value={clock.timeZone}
        getOptionLabel={zoneName}
        // One chosen in another browser may not be in this one's list.
        isOptionEqualToValue={(option, value) => option === value}
        onChange={(_, timeZone) => set({ timeZone })}
        renderInput={(params) => (
          <TextField
            {...params}
            label="Time zone"
            placeholder="Same as this device"
            InputLabelProps={{ ...params.InputLabelProps, shrink: true }}
          />
        )}
      />
      <SelectField
        label="Time format"
        value={clock.format}
        options={CLOCK_FORMATS}
        labels={formatLabels}
        onChange={(format) => set({ format })}
      />
      <SwitchField label="Show seconds" checked={clock.seconds} onChange={(seconds) => set({ seconds })} />
      <SwitchField label="Show the date" checked={clock.date} onChange={(date) => set({ date })} />
      <SliderField label="Size" unit="px" value={clock.size} {...CLOCK_SIZE} onChange={(size) => set({ size })} />
      <SelectField
        label="Font"
        value={clock.font}
        options={CLOCK_FONTS}
        labels={fontLabels}
        onChange={(font) => set({ font })}
      />
      <SelectField
        label="Thickness"
        value={clock.weight}
        options={CLOCK_WEIGHTS}
        labels={weightLabels}
        onChange={(weight) => set({ weight })}
      />
    </>
  );
}

function LinksOptions({ links, edit }: { links: WidgetOf<"links">; edit: EditXenStart }) {
  const set = setter(links, edit);
  return (
    <>
      <Typography variant="body2" color="text.secondary">
        Click an empty box to add a link. Click a link to change it, or drag it to move it.
      </Typography>
      <StepperField
        label="Columns"
        value={links.columns}
        max={MAX_LINK_COLUMNS}
        onChange={(columns) => edit((latest) => resizeLinks(latest, links.id, { columns }))}
      />
      <StepperField
        label="Rows"
        value={linkRows(links)}
        // There is always a box for every link.
        min={Math.max(Math.ceil(links.items.length / links.columns), 1)}
        max={MAX_LINK_ROWS}
        onChange={(rows) => edit((latest) => resizeLinks(latest, links.id, { rows }))}
      />
      <SelectField
        label="Tile size"
        value={links.tileSize}
        options={TILE_SIZES}
        labels={sizeLabels}
        onChange={(tileSize) => set({ tileSize })}
      />
      <SelectField
        label="Tile shape"
        value={links.shape}
        options={TILE_SHAPES}
        labels={shapeLabels}
        onChange={(shape) => set({ shape })}
      />
      {/* Small tiles are only icons. */}
      {links.tileSize !== "small" && (
        <SwitchField label="Show link names" checked={links.labels} onChange={(labels) => set({ labels })} />
      )}
    </>
  );
}

interface Props {
  widget: Widget;
  region: WidgetRegion;
  config: XenStartConfig;
  edit: EditXenStart;
}

/** The settings this type of widget has. */
export default function WidgetOptions({ widget, region, config, edit }: Props) {
  if (widget.type === "spacer") return <SpacerOptions spacer={widget} region={region} edit={edit} />;
  if (widget.type === "search") return <SearchOptions search={widget} engines={config.engines} edit={edit} />;
  return (
    <>
      <LiveTextField
        label="Title (optional)"
        value={widget.title}
        maxLength={MAX_TITLE}
        onChange={(title) => setter<Widget>(widget, edit)({ title })}
      />
      {widget.type === "clock" && <ClockOptions clock={widget} edit={edit} />}
      {widget.type === "links" && <LinksOptions links={widget} edit={edit} />}
    </>
  );
}
