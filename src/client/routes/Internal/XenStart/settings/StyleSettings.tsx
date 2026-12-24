import { Alert, Button, Stack, useTheme } from "@mui/material";
import type { XenStartConfig } from "@shared/xenstart";
import {
  applyPreset,
  CARD_RADII,
  CLOCK_FONTS,
  CLOCK_WEIGHTS,
  isDefaultStyle,
  OPACITY_STEP,
  STYLE_PRESETS,
  TEXT_FONTS,
  TEXT_SCALES,
  TILE_SHAPES,
  type XenStartStyle,
} from "@shared/xenstartStyle";
import type { EditXenStart } from "../../../../hooks/xenstart/useXenStartEditor";
import { flatten, toHex } from "../../../../theme/contrast";
import { fixReadability, readability } from "../pageStyle";
import { ColorField, Group, SelectField, SliderField, SwitchField } from "./fields";

const fontLabels = {
  roboto: "Roboto",
  system: "This device's font",
  serif: "Serif",
  mono: "Monospace",
  inherit: "Same as the text",
};
const scaleLabels = { small: "Small", default: "Default", large: "Large", xl: "Extra large" };
const radiusLabels = { sm: "Slightly rounded", md: "Small", lg: "Medium", xl: "Large", pill: "Very round" };
const weightLabels = { 300: "Light", 400: "Regular", 500: "Medium", 700: "Bold" };
const shapeLabels = { rounded: "Like the cards", square: "Square", circle: "Circle" };
const presetLabels = { default: "Default", glass: "Glass", minimal: "Minimal" };

type Groups = "card" | "text" | "clock" | "tiles";

interface Props {
  config: XenStartConfig;
  hasImage: boolean;
  edit: EditXenStart;
}

export default function StyleSettings({ config, hasImage, edit }: Props) {
  const theme = useTheme();
  const { palette } = theme;
  const { style, background } = config;
  const { card, text, clock, tiles } = style;
  const ground = { image: hasImage, dim: background.dim };

  const setStyle = (change: (style: XenStartStyle) => XenStartStyle, key?: string) =>
    edit((latest) => ({ ...latest, style: change(latest.style) }), { key });
  const set = <G extends Groups>(group: G, patch: Partial<XenStartStyle[G]>) =>
    setStyle(
      (latest) => ({ ...latest, [group]: { ...latest[group], ...patch } }),
      `style-${group}-${Object.keys(patch).join()}`,
    );

  const readable = readability(theme, style, ground);
  const isDefault = isDefaultStyle(style);

  return (
    <Stack spacing={3}>
      <Group title="Start from">
        <Stack direction="row" spacing={1}>
          {STYLE_PRESETS.map((preset) => (
            <Button
              key={preset}
              variant="outlined"
              size="small"
              sx={{ flex: 1 }}
              onClick={() => setStyle((latest) => applyPreset(latest, preset))}
            >
              {presetLabels[preset]}
            </Button>
          ))}
        </Stack>
      </Group>
      {!(readable.cards && readable.accent && readable.page) && (
        <Alert
          severity="warning"
          action={
            <Button
              color="inherit"
              size="small"
              sx={{ whiteSpace: "nowrap" }}
              onClick={() => {
                const fixed = fixReadability(theme, style, ground);
                edit((latest) => ({
                  ...latest,
                  background: { ...latest.background, dim: fixed.dim },
                  style: {
                    ...latest.style,
                    accent: fixed.style.accent,
                    card: { ...latest.style.card, opacity: fixed.style.card.opacity },
                    text: { ...latest.style.text, color: fixed.style.text.color },
                  },
                }));
              }}
            >
              Fix for me
            </Button>
          }
        >
          {!readable.cards
            ? "Text on the cards may be hard to read."
            : !readable.accent
              ? "Links and buttons on the cards may be hard to read."
              : "Text on the background image may be hard to read."}
        </Alert>
      )}
      <Group title="Cards">
        <ColorField
          label="Card color"
          value={card.color}
          fallback={toHex(palette.background.paper)}
          onChange={(color) => set("card", { color })}
        />
        <SliderField
          label="Card opacity"
          unit="%"
          value={card.opacity}
          max={100}
          step={OPACITY_STEP}
          onChange={(opacity) => set("card", { opacity })}
        />
        <SwitchField label="Blur what is behind cards" checked={card.blur} onChange={(blur) => set("card", { blur })} />
        <SwitchField label="Card border" checked={card.border} onChange={(border) => set("card", { border })} />
        {card.border && (
          <ColorField
            label="Border color"
            value={card.borderColor}
            fallback={toHex(flatten(palette.divider, palette.background.paper))}
            onChange={(borderColor) => set("card", { borderColor })}
          />
        )}
        <SelectField
          label="Corners"
          value={card.radius}
          options={CARD_RADII}
          labels={radiusLabels}
          onChange={(radius) => set("card", { radius })}
        />
      </Group>
      <Group title="Text">
        <SelectField
          label="Font"
          value={text.font}
          options={TEXT_FONTS}
          labels={fontLabels}
          onChange={(font) => set("text", { font })}
        />
        <SelectField
          label="Text size"
          value={text.scale}
          options={TEXT_SCALES}
          labels={scaleLabels}
          onChange={(scale) => set("text", { scale })}
        />
        <ColorField
          label="Text color"
          value={text.color}
          fallback={toHex(flatten(palette.text.primary, palette.background.paper))}
          onChange={(color) => set("text", { color })}
        />
        <ColorField
          label="Accent color"
          value={style.accent}
          fallback={toHex(palette.primary.main)}
          onChange={(accent) => setStyle((latest) => ({ ...latest, accent }), "style-accent")}
        />
      </Group>
      <Group title="Clock">
        <SelectField
          label="Clock font"
          value={clock.font}
          options={CLOCK_FONTS}
          labels={fontLabels}
          onChange={(font) => set("clock", { font })}
        />
        <SelectField
          label="Clock weight"
          value={clock.weight}
          options={CLOCK_WEIGHTS}
          labels={weightLabels}
          onChange={(weight) => set("clock", { weight })}
        />
      </Group>
      <Group title="Link tiles">
        <SelectField
          label="Shape"
          value={tiles.shape}
          options={TILE_SHAPES}
          labels={shapeLabels}
          onChange={(shape) => set("tiles", { shape })}
        />
        <SwitchField label="Show titles" checked={tiles.labels} onChange={(labels) => set("tiles", { labels })} />
      </Group>
      <Button
        disabled={isDefault}
        onClick={() => setStyle((latest) => applyPreset(latest, "default"))}
        sx={{ alignSelf: "flex-start" }}
      >
        Reset style
      </Button>
    </Stack>
  );
}
