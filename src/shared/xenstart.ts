import { DEFAULT_SEARCH, type SearchSettings } from "./xenstartSearch";
import { DEFAULT_STYLE, type XenStartStyle } from "./xenstartStyle";

export { parseWebUrl as parseQuickLinkUrl } from "./xenstartSearch";

export const XENSTART_PATH = "/internal/xenstart";
/** Said when a save lost to another tab and could not be applied on top of it. */
export const XENSTART_CONFLICT = "XenStart changed in another tab. Try again.";
export const GRID_DIMENSION_LIMIT = 6;
export const QUICK_LINK_LIMIT = GRID_DIMENSION_LIMIT ** 2;
export const WIDGET_SIZES = ["small", "medium", "large"] as const;
export type WidgetSize = (typeof WIDGET_SIZES)[number];
export const BACKGROUND_UPLOAD_LIMIT = 10 * 1024 * 1024;
export const BACKGROUND_FITS = ["cover", "contain", "fill", "none"] as const;
export type BackgroundFit = (typeof BACKGROUND_FITS)[number];
export const DEFAULT_BACKGROUND_FIT: BackgroundFit = "cover";

/** How much of the page colour covers the background image, in percent. */
export const MAX_BACKGROUND_DIM = 90;
export const DEFAULT_BACKGROUND_DIM = 72;

export const HUB_SECTIONS = ["pinned", "attention", "activity"] as const;

export const CLOCK_FORMATS = ["locale", "12-hour", "24-hour"] as const;
export type ClockFormat = (typeof CLOCK_FORMATS)[number];

export const WIDGET_REGIONS = ["top", "center", "left", "right", "bottom"] as const;
export const WIDGET_TYPES = ["search", "links", "clock", "today", ...HUB_SECTIONS] as const;
export type WidgetRegion = (typeof WIDGET_REGIONS)[number];
export type WidgetType = (typeof WIDGET_TYPES)[number];
export type WidgetLayout = Record<WidgetRegion, WidgetType[]>;

export const CENTER_REGIONS = ["top", "center", "bottom"] as const;
export const REGION_ALIGNMENTS = ["start", "center", "end"] as const;
export const REGION_HEIGHT_SHARES = [1, 2, 3, 4] as const;
export const REGION_PADDING_STEP = 8;
export const MAX_REGION_PADDING = 160;

export interface RegionStyle {
  height?: (typeof REGION_HEIGHT_SHARES)[number] | null;
  alignment?: (typeof REGION_ALIGNMENTS)[number];
  paddingTop?: number;
}

export type RegionStyles = Partial<Record<WidgetRegion, RegionStyle>>;

export function regionStyle(region: WidgetRegion, styles: RegionStyles = {}): Required<RegionStyle> {
  return {
    height: region === "top" || region === "bottom" ? 1 : null,
    alignment: region === "bottom" ? "end" : "start",
    paddingTop: 0,
    ...styles[region],
  };
}

export function withRegionStyle(styles: RegionStyles, region: WidgetRegion, style: RegionStyle): RegionStyles {
  const defaults = regionStyle(region);
  const overrides: RegionStyle = {};
  if (style.height !== undefined && style.height !== defaults.height) overrides.height = style.height;
  if (style.alignment !== undefined && style.alignment !== defaults.alignment) overrides.alignment = style.alignment;
  if (style.paddingTop !== undefined && style.paddingTop !== defaults.paddingTop)
    overrides.paddingTop = style.paddingTop;
  const next = { ...styles };
  if (Object.keys(overrides).length) next[region] = overrides;
  else delete next[region];
  return next;
}

export type HubSection = (typeof HUB_SECTIONS)[number];

export interface QuickLink {
  id: string;
  label: string;
  url: string;
  iconUrl?: string;
  slot?: number;
}

export function quickLinkSlots(links: QuickLink[]): (QuickLink | undefined)[] {
  const slots = Array.from<QuickLink | undefined>({ length: QUICK_LINK_LIMIT });
  for (const link of links) {
    if (link.slot !== undefined) slots[link.slot] = link;
  }
  let index = 0;
  for (const link of links) {
    if (link.slot !== undefined) continue;
    while (slots[index]) index++;
    slots[index++] = link;
  }
  return slots;
}

export function linksFromSlots(slots: (QuickLink | undefined)[]): QuickLink[] {
  return slots.flatMap((link, slot) => (link ? [{ ...link, slot }] : []));
}

export function moveQuickLink(
  links: QuickLink[],
  id: string,
  destination: number,
  visibleSlots: number,
): QuickLink[] | null {
  const slots = quickLinkSlots(links);
  const source = slots.findIndex((link) => link?.id === id);
  if (source < 0 || source >= visibleSlots || destination < 0 || destination >= visibleSlots) return null;
  if (source === destination) return links;
  if (!slots[destination]) {
    slots[destination] = slots[source];
    slots[source] = undefined;
  } else {
    // Reorder the occupied tiles while leaving empty slots where the user put them.
    const occupied = slots.flatMap((link, slot) => (link ? [slot] : []));
    const sorted = occupied.map((slot) => slots[slot]);
    sorted.splice(occupied.indexOf(destination), 0, ...sorted.splice(occupied.indexOf(source), 1));
    occupied.forEach((slot, index) => (slots[slot] = sorted[index]));
  }
  return linksFromSlots(slots);
}

export interface BookmarkMetadata {
  label: string;
  iconUrl?: string;
}

export interface XenStartConfig {
  revision: number;
  layout: WidgetLayout;
  regionStyles: RegionStyles;
  search: SearchSettings;
  links: { items: QuickLink[]; rows: number; columns: number; tileSize: WidgetSize };
  clock: { format: ClockFormat; size: WidgetSize; seconds: boolean; date: boolean };
  /** `imageId` names the uploaded image; `url` an image elsewhere. At most one is set. */
  background: { url: string; imageId: string | null; fit: BackgroundFit; dim: number };
  style: XenStartStyle;
}

export const defaultXenStartConfig = (): XenStartConfig => ({
  revision: 0,
  layout: { top: [], center: ["search", "links"], left: [], right: [], bottom: [] },
  regionStyles: {},
  search: structuredClone(DEFAULT_SEARCH),
  links: { items: [], rows: 2, columns: 6, tileSize: "medium" },
  clock: { format: "locale", size: "medium", seconds: true, date: false },
  background: { url: "", imageId: null, fit: DEFAULT_BACKGROUND_FIT, dim: DEFAULT_BACKGROUND_DIM },
  style: structuredClone(DEFAULT_STYLE),
});

/** What a link is called until its page's title is known. */
export const defaultLinkLabel = (url: URL) => url.hostname.replace(/^www\./i, "").slice(0, 80);

/** Where a site's icon usually is, for pages that don't name one. */
export const fallbackIconUrl = (url: URL | string) => new URL("/favicon.ico", url).href;
