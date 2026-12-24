// Every change a person can make to their start page, as a function from one config to the next. They are pure, and doing
// one twice is the same as doing it once, so a change can be shown at once, saved a moment later, and applied again on top
// of what another tab saved in between. One that no longer makes sense (the link was removed meanwhile) throws an EditError
// whose message is shown to the person.

import {
  linksFromSlots,
  moveQuickLink,
  quickLinkSlots,
  WIDGET_REGIONS,
  type QuickLink,
  type WidgetLayout,
  type WidgetRegion,
  type WidgetType,
  type XenStartConfig,
} from "./xenstart";
import { engineProblem, type SearchEngine } from "./xenstartSearch";

export class EditError extends Error {}

const withLinks = (config: XenStartConfig, items: QuickLink[]): XenStartConfig => ({
  ...config,
  links: { ...config.links, items },
});

const visibleSlots = ({ links }: XenStartConfig) => links.rows * links.columns;

export function addLink(config: XenStartConfig, link: Omit<QuickLink, "slot">, slot: number): XenStartConfig {
  const slots = quickLinkSlots(config.links.items);
  if (slots[slot]?.id === link.id) return config;
  if (slot >= visibleSlots(config) || slots[slot]) throw new EditError("That quick-link spot is no longer available.");
  slots[slot] = link;
  return withLinks(config, linksFromSlots(slots));
}

/** Changes only what the person edited, so a new title from another tab survives a new address from this one. */
export function editLink(
  config: XenStartConfig,
  original: QuickLink,
  edited: Pick<QuickLink, "label" | "url" | "iconUrl">,
): XenStartConfig {
  if (!config.links.items.some((link) => link.id === original.id))
    throw new EditError("That link was removed in another tab.");
  const movedSite = edited.url !== original.url;
  return withLinks(
    config,
    config.links.items.map((link) =>
      link.id === original.id
        ? {
            ...link,
            ...(edited.label !== original.label && { label: edited.label }),
            ...(movedSite && { url: edited.url, iconUrl: edited.iconUrl }),
          }
        : link,
    ),
  );
}

export const removeLink = (config: XenStartConfig, id: string): XenStartConfig =>
  // Fix every link to its slot first, or the ones without one would shift into the gap.
  withLinks(
    config,
    linksFromSlots(quickLinkSlots(config.links.items)).filter((link) => link.id !== id),
  );

/** Undo of a removal: back to its old slot, or the first free one if something took it. */
export function restoreLink(config: XenStartConfig, link: QuickLink): XenStartConfig {
  const slots = quickLinkSlots(config.links.items);
  if (slots.some((other) => other?.id === link.id)) return config;
  const slot = link.slot !== undefined && !slots[link.slot] ? link.slot : slots.findIndex((other) => !other);
  if (slot < 0) throw new EditError("There is no free spot for that link.");
  slots[slot] = link;
  return withLinks(config, linksFromSlots(slots));
}

export function moveLink(config: XenStartConfig, id: string, slot: number): XenStartConfig {
  const items = moveQuickLink(config.links.items, id, slot, visibleSlots(config));
  if (!items) throw new EditError("That quick-link spot is no longer available.");
  return withLinks(config, items);
}

export const widgetRegion = (layout: WidgetLayout, widget: WidgetType): WidgetRegion | undefined =>
  WIDGET_REGIONS.find((region) => layout[region].includes(widget));

export const placedWidgets = (layout: WidgetLayout): WidgetType[] => WIDGET_REGIONS.flatMap((region) => layout[region]);

export function removeWidget(config: XenStartConfig, widget: WidgetType): XenStartConfig {
  const region = widgetRegion(config.layout, widget);
  if (!region) return config;
  return {
    ...config,
    layout: { ...config.layout, [region]: config.layout[region].filter((other) => other !== widget) },
  };
}

/** Put a widget in a region, taking it from wherever it was. `index` counts the region's other widgets; last by default. */
export function placeWidget(
  config: XenStartConfig,
  widget: WidgetType,
  region: WidgetRegion,
  index = Infinity,
): XenStartConfig {
  const without = removeWidget(config, widget);
  const widgets = [...without.layout[region]];
  widgets.splice(Math.min(index, widgets.length), 0, widget);
  return { ...without, layout: { ...without.layout, [region]: widgets } };
}

/**
 * Where a widget lands one step earlier (-1) or later (1) in the order widgets stack on a phone, crossing into the next
 * region that has widgets when it reaches the end of its own. Null at either end. Pass the answer to placeWidget.
 */
export function nudgedPlace(layout: WidgetLayout, widget: WidgetType, step: -1 | 1) {
  const order = placedWidgets(layout);
  const from = order.indexOf(widget);
  const neighbour = order[from + step];
  if (from < 0 || !neighbour) return null;
  const region = widgetRegion(layout, neighbour)!;
  const at = layout[region].filter((other) => other !== widget).indexOf(neighbour);
  const sameRegion = widgetRegion(layout, widget) === region;
  // Into another region: next to the neighbour, on the side it came from.
  return { region, index: sameRegion ? (step < 0 ? at : at + 1) : step < 0 ? at + 1 : at };
}

/** Add an engine, or replace the one with the same id. */
export function saveEngine(config: XenStartConfig, engine: SearchEngine): XenStartConfig {
  const { custom } = config.search;
  const problem = engineProblem(
    engine,
    custom.filter((other) => other.id !== engine.id),
  );
  if (problem) throw new EditError(problem);
  const exists = custom.some((other) => other.id === engine.id);
  return {
    ...config,
    search: {
      ...config.search,
      custom: exists ? custom.map((other) => (other.id === engine.id ? engine : other)) : [...custom, engine],
    },
  };
}

export const removeEngine = (config: XenStartConfig, id: string): XenStartConfig => ({
  ...config,
  search: {
    ...config.search,
    custom: config.search.custom.filter((engine) => engine.id !== id),
    engine: config.search.engine === id ? "google" : config.search.engine,
  },
});
