import { useMemo } from "react";
import { Autocomplete, Button, TextField, Typography } from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import {
  canFill,
  CLOCK_FORMATS,
  CLOCK_SIZE,
  MAX_LINK_COLUMNS,
  MAX_LINK_SPOTS,
  MAX_TITLE,
  SPACER_HEIGHT,
  TILE_SIZES,
  type Widget,
  type WidgetOf,
  type WidgetRegion,
  type XenStartConfig,
} from "@shared/xenstart";
import { editWidget } from "@shared/xenstartEdit";
import { CLOCK_FONTS, CLOCK_WEIGHTS, TILE_SHAPES } from "@shared/xenstartStyle";
import type { EditXenStart } from "../../../../hooks/xenstart/useXenStartEditor";
import { fontLabels, regionNames } from "../labels";
import { LiveTextField, SelectField, SliderField, SwitchField } from "./fields";
import SearchOptions from "./SearchOptions";

const columnCounts = Array.from({ length: MAX_LINK_COLUMNS }, (_, index) => index + 1);
const formatLabels = { locale: "Same as this device", "12-hour": "12-hour", "24-hour": "24-hour" };
const weightLabels = { 300: "Light", 400: "Regular", 500: "Medium", 700: "Bold" };
const sizeLabels = { small: "Small", medium: "Medium", large: "Large" };
const shapeLabels = { rounded: "Like the cards", square: "Square", circle: "Circle" };

/** Changes some of a widget's settings. Only what changes with every step of a slider or key needs a `key`. */
const setter =
  <T extends Widget>(widget: T, edit: EditXenStart) =>
  (patch: Partial<Omit<T, "id" | "type">>) =>
    edit((config) => editWidget(config, widget, patch), { key: `${widget.id}-${Object.keys(patch).join()}` });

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
        <SliderField
          label="Height"
          unit="px"
          value={spacer.height}
          {...SPACER_HEIGHT}
          onChange={(height) => set({ height })}
        />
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

function LinksOptions({
  links,
  edit,
  onAddLink,
}: {
  links: WidgetOf<"links">;
  edit: EditXenStart;
  onAddLink: () => void;
}) {
  const set = setter(links, edit);
  return (
    <>
      <Typography variant="body2" color="text.secondary">
        Click a blank spot to add a link. Click a link to change it, or drag it to move it.
      </Typography>
      <Button variant="outlined" startIcon={<AddIcon />} onClick={onAddLink} sx={{ alignSelf: "flex-start" }}>
        Add link
      </Button>
      <SliderField
        label="Spots"
        value={Math.max(links.spots, links.items.length)}
        min={1}
        max={Math.max(MAX_LINK_SPOTS, links.items.length)}
        step={1}
        onChange={(spots) => set({ spots: Math.max(spots, links.items.length) })}
      />
      <SelectField
        label="Links per row, at most"
        value={links.columns}
        options={columnCounts}
        onChange={(columns) => set({ columns })}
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
      <SwitchField label="Show link names" checked={links.labels} onChange={(labels) => set({ labels })} />
    </>
  );
}

interface Props {
  widget: Widget;
  region: WidgetRegion;
  config: XenStartConfig;
  edit: EditXenStart;
  onAddLink: () => void;
}

/** The settings this type of widget has. */
export default function WidgetOptions({ widget, region, config, edit, onAddLink }: Props) {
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
      {widget.type === "links" && <LinksOptions links={widget} edit={edit} onAddLink={onAddLink} />}
    </>
  );
}
