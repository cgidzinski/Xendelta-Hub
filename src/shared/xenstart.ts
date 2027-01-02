import type { SearchEngine } from "./xenstartSearch";
import { DEFAULT_STYLE, type ClockFont, type ClockWeight, type TileShape, type XenStartStyle } from "./xenstartStyle";

export { parseWebUrl as parseQuickLinkUrl } from "./xenstartSearch";

export const XENSTART_PATH = "/internal/xenstart";
/** Said when a save lost to another tab and could not be applied on top of it. */
export const XENSTART_CONFLICT = "XenStart changed in another tab. Try again.";

export const BACKGROUND_UPLOAD_LIMIT = 10 * 1024 * 1024;
export const BACKGROUND_FITS = ["cover", "contain", "fill", "none"] as const;
export type BackgroundFit = (typeof BACKGROUND_FITS)[number];
export const DEFAULT_BACKGROUND_FIT: BackgroundFit = "cover";
/** How much of the page colour covers the background image, in percent. */
export const MAX_BACKGROUND_DIM = 90;
export const DEFAULT_BACKGROUND_DIM = 72;

/** In the order they stack on a phone. */
export const WIDGET_REGIONS = ["top", "center", "left", "right", "bottom"] as const;
export type WidgetRegion = (typeof WIDGET_REGIONS)[number];
export const HUB_SECTIONS = ["pinned", "attention", "activity"] as const;
export type HubSection = (typeof HUB_SECTIONS)[number];
export const WIDGET_TYPES = ["spacer", "clock", "search", "links", "today", ...HUB_SECTIONS] as const;
export type WidgetType = (typeof WIDGET_TYPES)[number];
/** Far more than fits a page: they only keep one person's page from growing without end. */
export const WIDGET_LIMIT = 60;
export const LINK_LIMIT = 100;
export const MAX_TITLE = 40;

export const CLOCK_FORMATS = ["locale", "12-hour", "24-hour"] as const;
export type ClockFormat = (typeof CLOCK_FORMATS)[number];
export const CLOCK_SIZE = { min: 24, max: 160, step: 4 } as const;
/** In px. */
export const SEARCH_WIDTH = { min: 200, max: 1600, step: 10 } as const;
export const TILE_SIZES = ["small", "medium", "large"] as const;
export type TileSize = (typeof TILE_SIZES)[number];
export const MAX_LINK_COLUMNS = 8;
export const MAX_LINK_ROWS = 12;
/** What a spacer's height is in. "%" is of the window's height. */
export const SPACER_UNITS = ["px", "%"] as const;
export type SpacerUnit = (typeof SPACER_UNITS)[number];
/** A height is a whole number. `step` is for dragging: any height in between can be typed. */
export const SPACER_HEIGHT = { px: { min: 1, max: 2000, step: 4 }, "%": { min: 1, max: 100, step: 1 } } as const;
export const isSpacerHeight = (height: number, unit: SpacerUnit) =>
  Number.isInteger(height) && height >= SPACER_HEIGHT[unit].min && height <= SPACER_HEIGHT[unit].max;
export const WIDGET_GAP = { min: 0, max: 48, step: 4 } as const;
export const PAGE_SIDES = { min: 0, max: 240, step: 8 } as const;

export interface QuickLink {
  id: string;
  label: string;
  url: string;
  /** An image's address, or an icon that ships with the app (isSiteIcon). */
  iconUrl?: string;
  /** The person chose the icon, so a new address for the link keeps it. */
  ownIcon?: boolean;
  /** The box it is in, counting along the rows of its group from 0. No other link in the group has the same. */
  slot: number;
}

interface Titled {
  /** Shown above the widget, or in place of its own name. Empty for none. */
  title: string;
}

/** The settings each type of widget has. Every widget keeps its own, so a page can have several of one type. */
interface WidgetSettings {
  /** `fill` takes the height left in its area, where the area has any (see fillsArea). */
  spacer: { height: number; unit: SpacerUnit; fill: boolean };
  /** `timeZone` is null for the device's own. `size` is in px, and shrinks to fit a narrow area. */
  clock: Titled & {
    timeZone: string | null;
    format: ClockFormat;
    seconds: boolean;
    date: boolean;
    size: number;
    font: ClockFont;
    weight: ClockWeight;
  };
  /**
   * `engine` is the id of a built-in engine or one in the page's `engines`. `width` is in px, and
   * shrinks to fit its area; `wide` takes the full width of the area instead.
   */
  search: { engine: string; newTab: boolean; width: number; wide: boolean };
  /**
   * The grid is `columns` by `rows`: boxes that each hold one link or none. `labels` shows the links'
   * titles. A "rounded" tile takes the cards' corners.
   */
  links: Titled & {
    items: QuickLink[];
    columns: number;
    rows: number;
    tileSize: TileSize;
    labels: boolean;
    shape: TileShape;
  };
  today: Titled;
  pinned: Titled;
  attention: Titled;
  activity: Titled;
}

/** One widget on a page: WidgetOf<"clock"> for a type, Widget for any. */
export type WidgetOf<T extends WidgetType> = { [K in T]: { id: string; type: K } & WidgetSettings[K] }[T];
export type Widget = WidgetOf<WidgetType>;
export type WidgetLayout = Record<WidgetRegion, Widget[]>;

const NEW_WIDGET: WidgetSettings = {
  spacer: { height: 40, unit: "px", fill: false },
  clock: {
    title: "",
    timeZone: null,
    format: "locale",
    seconds: false,
    date: true,
    size: 64,
    font: "inherit",
    weight: 500,
  },
  search: { engine: "google", newTab: false, width: 550, wide: false },
  links: { title: "", items: [], columns: 6, rows: 1, tileSize: "medium", labels: true, shape: "rounded" },
  today: { title: "" },
  pinned: { title: "" },
  attention: { title: "" },
  activity: { title: "" },
};

export const newWidget = <T extends WidgetType>(
  type: T,
  id: string,
  settings: Partial<WidgetSettings[T]> = {},
): WidgetOf<T> => ({ id, type, ...structuredClone(NEW_WIDGET[type]), ...settings }) as WidgetOf<T>;

/** The rows a group of links has: the ones it was given, or more when its links need them. */
export const linkRows = ({ items, columns, rows }: Pick<WidgetOf<"links">, "items" | "columns" | "rows">) =>
  Math.max(rows, ...items.map(({ slot }) => Math.floor(slot / columns) + 1));
/** The boxes of a group that have no link. */
export function emptySlots(group: Pick<WidgetOf<"links">, "items" | "columns" | "rows">): number[] {
  const taken = new Set(group.items.map(({ slot }) => slot));
  return Array.from({ length: linkRows(group) * group.columns }, (_, slot) => slot).filter((slot) => !taken.has(slot));
}
/** Every link in a box of its own: the one it has, or the first empty one if it has none or another link is there. */
export function placeLinks<T extends { slot?: number }>(links: readonly T[]): (T & { slot: number })[] {
  const taken = new Set<number>();
  const keeps = links.map(({ slot }) => slot !== undefined && !taken.has(slot) && !!taken.add(slot));
  let free = 0;
  return links.map((link, i) => {
    if (keeps[i]) return link as T & { slot: number };
    while (taken.has(free)) free++;
    taken.add(free);
    return { ...link, slot: free };
  });
}

/** Only these areas are taller than what is in them, so only there is there something to fill. */
export const canFill = (region: WidgetRegion) => region !== "top" && region !== "bottom";
export const fillsArea = (widget: Widget, region: WidgetRegion) =>
  widget.type === "spacer" && widget.fill && canFill(region);

export interface BookmarkMetadata {
  label: string;
  iconUrl?: string;
}

export interface XenStartConfig {
  revision: number;
  layout: WidgetLayout;
  /** The search engines the person added. Every search box can use them. */
  engines: SearchEngine[];
  /** In px: between widgets, and at the left and right of the page (on a computer). */
  spacing: { gap: number; sides: number };
  /** `imageId` is the uploaded image's file; `url` an image elsewhere. At most one is set. */
  background: { url: string; imageId: string | null; fit: BackgroundFit; dim: number };
  style: XenStartStyle;
}

export const defaultXenStartConfig = (): XenStartConfig => ({
  revision: 0,
  layout: {
    top: [],
    // The search box and links in the middle of the page. The ids are fixed, so changing this page before it was ever
    // saved finds the same widgets wherever it is opened.
    center: [
      newWidget("spacer", "space-above", { fill: true }),
      newWidget("search", "search"),
      newWidget("links", "links"),
      newWidget("spacer", "space-below", { fill: true }),
    ],
    left: [],
    right: [],
    bottom: [],
  },
  engines: [],
  spacing: { gap: 16, sides: 24 },
  background: { url: "", imageId: null, fit: DEFAULT_BACKGROUND_FIT, dim: DEFAULT_BACKGROUND_DIM },
  style: structuredClone(DEFAULT_STYLE),
});

/** What a link is called until its page's title is known. */
/** What to call a website that doesn't say: "Example" for example.com, and the whole host when it has more parts. */
export function defaultLinkLabel(url: URL): string {
  const host = url.hostname.replace(/^www\./i, "");
  const [name, ending, ...more] = host.split(".");
  const plain = more.length || !/^[a-z]{2,}$/i.test(ending ?? "") ? host : name[0].toUpperCase() + name.slice(1);
  return plain.slice(0, 80);
}

/** An icon that ships with the app, as a link that it was chosen for keeps it. */
export const isSiteIcon = (value: string) => /^\/site-icons\/[a-z0-9-]+\.webp$/.test(value);

/** Where a site's icon usually is, for pages that don't name one. */
export const fallbackIconUrl = (url: URL | string) => new URL("/favicon.ico", url).href;

export function isTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}
