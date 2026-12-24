import { z } from "zod";
import {
  BACKGROUND_FITS,
  CLOCK_FORMATS,
  GRID_DIMENSION_LIMIT,
  MAX_BACKGROUND_DIM,
  MAX_REGION_PADDING,
  parseQuickLinkUrl,
  QUICK_LINK_LIMIT,
  REGION_ALIGNMENTS,
  REGION_HEIGHT_SHARES,
  REGION_PADDING_STEP,
  WIDGET_REGIONS,
  WIDGET_SIZES,
  WIDGET_TYPES,
} from "@shared/xenstart";
import { allEngines, isEngineUrl, MAX_ENGINE_NAME, MAX_ENGINE_URL, MAX_KEYWORD } from "@shared/xenstartSearch";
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

const quickLink = z.object({
  id: z.uuid(),
  label: z.string().trim().min(1).max(80),
  url: z.string().trim().max(2048).refine(parseQuickLinkUrl, "Enter an HTTP or HTTPS website URL."),
  iconUrl: z.string().max(2048).refine(parseQuickLinkUrl).optional(),
  slot: z
    .number()
    .int()
    .min(0)
    .max(QUICK_LINK_LIMIT - 1)
    .optional(),
});

export const xenStartBookmarkSchema = z.object({ url: quickLink.shape.url });
export const xenStartBackgroundParams = z.object({ imageId: z.uuid() });

const region = z.array(z.enum(WIDGET_TYPES)).max(WIDGET_TYPES.length);
const layout = z
  .strictObject({ top: region, center: region, left: region, right: region, bottom: region })
  .refine((regions) => {
    const widgets = WIDGET_REGIONS.flatMap((key) => regions[key]);
    return new Set(widgets).size === widgets.length;
  }, "Each widget can only be placed once.");

const regionPresentation = {
  alignment: z.enum(REGION_ALIGNMENTS).optional(),
  paddingTop: z.number().int().min(0).max(MAX_REGION_PADDING).multipleOf(REGION_PADDING_STEP).optional(),
};
const middleRegion = z
  .strictObject({
    ...regionPresentation,
    height: z.literal(REGION_HEIGHT_SHARES).nullable().optional(),
  })
  .optional();
const sideRegion = z.strictObject(regionPresentation).optional();

const isUnique = (values: Array<string | undefined>) => {
  const named = values.filter((value) => !!value).map((value) => value!.toLowerCase());
  return new Set(named).size === named.length;
};

const gridDimension = z.number().int().min(1).max(GRID_DIMENSION_LIMIT);
const links = z.strictObject({
  items: z
    .array(quickLink)
    .max(QUICK_LINK_LIMIT)
    .refine((items) => isUnique(items.map((link) => link.id)), "Quick-link IDs must be unique.")
    .refine((items) => isUnique(items.map((link) => link.slot?.toString())), "Quick-link slots must be unique."),
  rows: gridDimension,
  columns: gridDimension,
  tileSize: z.enum(WIDGET_SIZES),
});

const engine = z.object({
  id: z.uuid(),
  name: z.string().trim().min(1).max(MAX_ENGINE_NAME),
  url: z
    .string()
    .trim()
    .max(MAX_ENGINE_URL)
    .refine(isEngineUrl, "Enter an HTTP or HTTPS address with %s once, after the website's name."),
  keyword: z.string().trim().max(MAX_KEYWORD).regex(/^\S*$/, "A keyword can't contain spaces.").optional(),
});
// No limit on how many: the list is there to pick from. The request's size limit still applies.
const search = z
  .strictObject({
    engine: z.string(),
    custom: z
      .array(engine)
      .refine((custom) => isUnique(custom.map(({ id }) => id)), "Search-engine IDs must be unique.")
      .refine((custom) => isUnique(custom.map(({ name }) => name)), "Search engines need different names.")
      .refine((custom) => isUnique(custom.map(({ keyword }) => keyword)), "Search engines need different keywords."),
    switcher: z.boolean(),
    keywords: z.boolean(),
    newTab: z.boolean(),
  })
  .refine((value) => allEngines(value).some(({ id }) => id === value.engine), "Choose a search engine from the list.");

const background = z.strictObject({
  url: z
    .string()
    .trim()
    .max(2048)
    .refine((value) => value === "" || parseQuickLinkUrl(value)?.protocol === "https:", "Enter an HTTPS image URL."),
  imageId: z.uuid().nullable(),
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
  clock: z.strictObject({ font: z.enum(CLOCK_FONTS), weight: z.literal(CLOCK_WEIGHTS) }),
  tiles: z.strictObject({ labels: z.boolean(), shape: z.enum(TILE_SHAPES) }),
});

export const xenStartConfigSchema = z.strictObject({
  revision: z.number().int().nonnegative(),
  layout,
  regionStyles: z.strictObject({
    top: middleRegion,
    center: middleRegion,
    bottom: middleRegion,
    left: sideRegion,
    right: sideRegion,
  }),
  search,
  links,
  clock: z.strictObject({
    format: z.enum(CLOCK_FORMATS),
    size: z.enum(WIDGET_SIZES),
    seconds: z.boolean(),
    date: z.boolean(),
  }),
  background,
  style,
});
