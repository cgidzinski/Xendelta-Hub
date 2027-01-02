import { z } from "zod";
import {
  BACKGROUND_FITS,
  CLOCK_FORMATS,
  CLOCK_SIZE,
  isSiteIcon,
  isTimeZone,
  LINK_LIMIT,
  MAX_BACKGROUND_DIM,
  MAX_LINK_COLUMNS,
  MAX_LINK_ROWS,
  MAX_TITLE,
  PAGE_SIDES,
  parseQuickLinkUrl,
  isSpacerHeight,
  SEARCH_WIDTH,
  SPACER_UNITS,
  TILE_SIZES,
  WIDGET_GAP,
  WIDGET_LIMIT,
  type WidgetType,
} from "@shared/xenstart";
import { placedWidgets } from "@shared/xenstartEdit";
import { isEngineUrl, MAX_ENGINE_NAME, MAX_ENGINE_URL, SEARCH_ENGINES } from "@shared/xenstartSearch";
import {
  CARD_RADII,
  CLOCK_FONTS,
  CLOCK_WEIGHTS,
  OPACITY_STEP,
  STYLE_COLOR,
  TEXT_FONTS,
  TEXT_SCALES,
  TILE_SHAPES,
} from "@shared/xenstartStyle";
import { objectIdSchema } from "./core";

const quickLink = z.object({
  id: z.uuid(),
  label: z.string().trim().min(1).max(80),
  url: z.string().trim().max(2048).refine(parseQuickLinkUrl, "Enter an HTTP or HTTPS website URL."),
  iconUrl: z
    .string()
    .max(2048)
    .refine((value) => isSiteIcon(value) || parseQuickLinkUrl(value))
    .optional(),
  ownIcon: z.boolean().optional(),
  slot: z
    .number()
    .int()
    .min(0)
    .max(LINK_LIMIT - 1),
});

export const xenStartBookmarkSchema = z.object({ url: quickLink.shape.url });
export const xenStartBackgroundParams = z.object({ imageId: objectIdSchema });

const isUnique = (values: string[]) => new Set(values.map((value) => value.toLowerCase())).size === values.length;
const stepped = ({ min, max, step }: { min: number; max: number; step: number }) =>
  z.number().int().min(min).max(max).multipleOf(step);

/** Its id is a UUID, or a word for the ones a page starts with ("search"). */
const widgetOf = <T extends WidgetType, S extends z.ZodRawShape>(type: T, settings: S) =>
  z.strictObject({ id: z.string().regex(/^[a-z0-9-]{1,40}$/), type: z.literal(type), ...settings });
const title = z.string().trim().max(MAX_TITLE);

const widget = z.discriminatedUnion("type", [
  widgetOf("spacer", { height: z.number(), unit: z.enum(SPACER_UNITS), fill: z.boolean() }).refine(
    ({ height, unit }) => isSpacerHeight(height, unit),
    "Choose a height that fits the page.",
  ),
  widgetOf("clock", {
    title,
    timeZone: z.string().max(64).refine(isTimeZone, "Choose a time zone from the list.").nullable(),
    format: z.enum(CLOCK_FORMATS),
    seconds: z.boolean(),
    date: z.boolean(),
    size: stepped(CLOCK_SIZE),
    font: z.enum(CLOCK_FONTS),
    weight: z.literal(CLOCK_WEIGHTS),
  }),
  widgetOf("search", { engine: z.string(), newTab: z.boolean(), width: stepped(SEARCH_WIDTH), wide: z.boolean() }),
  widgetOf("links", {
    title,
    items: z
      .array(quickLink)
      .max(LINK_LIMIT)
      .refine((links) => new Set(links.map(({ slot }) => slot)).size === links.length, "Two links can't share a box."),
    columns: z.number().int().min(1).max(MAX_LINK_COLUMNS),
    rows: z.number().int().min(1).max(MAX_LINK_ROWS),
    tileSize: z.enum(TILE_SIZES),
    labels: z.boolean(),
    shape: z.enum(TILE_SHAPES),
  }),
  widgetOf("today", { title }),
  widgetOf("pinned", { title }),
  widgetOf("attention", { title }),
  widgetOf("activity", { title }),
]);
const region = z.array(widget).max(WIDGET_LIMIT);
const layout = z
  .strictObject({ top: region, center: region, left: region, right: region, bottom: region })
  .refine((regions) => placedWidgets(regions).length <= WIDGET_LIMIT, `A page can have up to ${WIDGET_LIMIT} widgets.`)
  .refine((regions) => isUnique(placedWidgets(regions).map(({ id }) => id)), "Widget IDs must be unique.")
  .refine(
    // Across the page, not only in one group: links are moved from group to group by their id.
    (regions) =>
      isUnique(placedWidgets(regions).flatMap((w) => (w.type === "links" ? w.items.map(({ id }) => id) : []))),
    "Quick-link IDs must be unique.",
  );

const engine = z.object({
  id: z.uuid(),
  name: z.string().trim().min(1).max(MAX_ENGINE_NAME),
  url: z
    .string()
    .trim()
    .max(MAX_ENGINE_URL)
    .refine(isEngineUrl, "Enter an HTTP or HTTPS address with %s once, after the website's name."),
});
// No limit on how many: the list is there to pick from. The request's size limit still applies.
const engines = z
  .array(engine)
  .refine((custom) => isUnique(custom.map(({ id }) => id)), "Search-engine IDs must be unique.")
  .refine((custom) => isUnique(custom.map(({ name }) => name)), "Search engines need different names.");

const background = z.strictObject({
  url: z
    .string()
    .trim()
    .max(2048)
    .refine((value) => value === "" || parseQuickLinkUrl(value)?.protocol === "https:", "Enter an HTTPS image URL."),
  imageId: objectIdSchema.nullable(),
  fit: z.enum(BACKGROUND_FITS),
  dim: z.number().int().min(0).max(MAX_BACKGROUND_DIM),
});

const color = z.string().regex(STYLE_COLOR, "Choose a colour like #1a2b3c.").nullable();
const style = z.strictObject({
  card: z.strictObject({
    color,
    opacity: z.number().int().min(0).max(100).multipleOf(OPACITY_STEP),
    blur: z.boolean(),
    border: z.boolean(),
    borderColor: color,
    radius: z.enum(CARD_RADII),
  }),
  text: z.strictObject({ font: z.enum(TEXT_FONTS), scale: z.enum(TEXT_SCALES), color }),
  accent: color,
});

export const xenStartConfigSchema = z
  .strictObject({
    revision: z.number().int().nonnegative(),
    layout,
    engines,
    spacing: z.strictObject({ gap: stepped(WIDGET_GAP), sides: stepped(PAGE_SIDES) }),
    background,
    style,
  })
  .refine((config) => {
    const known = new Set([...SEARCH_ENGINES, ...config.engines].map(({ id }) => id));
    return placedWidgets(config.layout).every((w) => w.type !== "search" || known.has(w.engine));
  }, "Choose a search engine from the list.");
