// Every change a person can make to their start page, as a function from one config to the next. They are pure, and doing
// one twice is the same as doing it once, so a change can be shown at once, saved a moment later, and applied again on top
// of what another tab saved in between. One that no longer makes sense (the widget was removed meanwhile) throws an
// EditError whose message is shown to the person.

import {
  LINK_LIMIT,
  linkRows,
  MAX_LINK_ROWS,
  placeLinks,
  WIDGET_LIMIT,
  WIDGET_REGIONS,
  type QuickLink,
  type Widget,
  type WidgetLayout,
  type WidgetOf,
  type WidgetRegion,
  type XenStartConfig,
} from "./xenstart";
import { engineProblem, type SearchEngine } from "./xenstartSearch";

export class EditError extends Error {}

const insert = <T>(list: readonly T[], index: number, item: T): T[] => list.toSpliced(index, 0, item);

export const placedWidgets = (layout: WidgetLayout): Widget[] => WIDGET_REGIONS.flatMap((region) => layout[region]);

/** Where a widget is: its region, and its place among the widgets there. */
export function findWidget(layout: WidgetLayout, id: string) {
  for (const region of WIDGET_REGIONS) {
    const index = layout[region].findIndex((widget) => widget.id === id);
    if (index >= 0) return { region, index, widget: layout[region][index] };
  }
  return undefined;
}

const mapWidgets = (config: XenStartConfig, change: (widget: Widget) => Widget): XenStartConfig => ({
  ...config,
  layout: Object.fromEntries(
    WIDGET_REGIONS.map((region) => [region, config.layout[region].map(change)]),
  ) as WidgetLayout,
});

/** `index` is among the region's other widgets; last by default. */
export function addWidget(
  config: XenStartConfig,
  widget: Widget,
  region: WidgetRegion,
  index = Infinity,
): XenStartConfig {
  const { layout } = config;
  if (findWidget(layout, widget.id)) return config;
  if (placedWidgets(layout).length >= WIDGET_LIMIT)
    throw new EditError(`A page can have up to ${WIDGET_LIMIT} widgets.`);
  return { ...config, layout: { ...layout, [region]: insert(layout[region], index, widget) } };
}

export function removeWidget(config: XenStartConfig, id: string): XenStartConfig {
  const found = findWidget(config.layout, id);
  if (!found) return config;
  const { region, index } = found;
  return { ...config, layout: { ...config.layout, [region]: config.layout[region].toSpliced(index, 1) } };
}

const removedElsewhere = () => new EditError("That widget was removed in another tab.");

export function moveWidget(config: XenStartConfig, id: string, region: WidgetRegion, index = Infinity): XenStartConfig {
  const found = findWidget(config.layout, id);
  if (!found) throw removedElsewhere();
  return addWidget(removeWidget(config, id), found.widget, region, index);
}

/** Change some of a widget's settings. The rest stay as they are, whichever tab set them. */
export function editWidget<T extends Widget>(
  config: XenStartConfig,
  { id }: T,
  patch: Partial<Omit<T, "id" | "type">>,
): XenStartConfig {
  if (!findWidget(config.layout, id)) throw removedElsewhere();
  return mapWidgets(config, (widget) => (widget.id === id ? { ...widget, ...patch } : widget));
}

/** A copy with ids of its own, to pass to addWidget. */
export function copyWidget(widget: Widget, newId: () => string): Widget {
  const copy = { ...structuredClone(widget), id: newId() };
  if (copy.type === "links") copy.items = copy.items.map((link) => ({ ...link, id: newId() }));
  return copy;
}

/** Where a widget that is added without choosing a place goes: last, but above a spacer that fills the rest. */
export function endOf(layout: WidgetLayout, region: WidgetRegion): number {
  const widgets = layout[region];
  const last = widgets.at(-1);
  return last?.type === "spacer" && last.fill ? widgets.length - 1 : widgets.length;
}

/**
 * Where a widget lands one step earlier (-1) or later (1) in the order widgets stack on a phone, crossing into the next
 * region that has widgets when it reaches the end of its own. Null at either end. Pass the answer to moveWidget.
 */
export function nudgedPlace(layout: WidgetLayout, id: string, step: -1 | 1) {
  const order = placedWidgets(layout);
  const from = order.findIndex((widget) => widget.id === id);
  const neighbour = order[from + step];
  if (from < 0 || !neighbour) return null;
  const { region } = findWidget(layout, neighbour.id)!;
  const at = layout[region].filter((other) => other.id !== id).indexOf(neighbour);
  const sameRegion = findWidget(layout, id)!.region === region;
  // Into another region: next to the neighbour, on the side it came from.
  return { region, index: sameRegion === step < 0 ? at : at + 1 };
}

const linkGroups = ({ layout }: XenStartConfig) =>
  placedWidgets(layout).filter((widget): widget is WidgetOf<"links"> => widget.type === "links");

const findLink = (config: XenStartConfig, id: string) =>
  linkGroups(config)
    .flatMap(({ items }) => items)
    .find((link) => link.id === id);

const mapLinks = (config: XenStartConfig, change: (items: QuickLink[], groupId: string) => QuickLink[]) =>
  mapWidgets(config, (widget) =>
    widget.type === "links" ? { ...widget, items: change(widget.items, widget.id) } : widget,
  );

const inLinkGroup = (config: XenStartConfig, groupId: string) => {
  const group = linkGroups(config).find(({ id }) => id === groupId);
  if (!group) throw removedElsewhere();
  return group;
};

/** Into the box `slot`, or the first empty one if that is taken or none is given. */
export function addLink(
  config: XenStartConfig,
  groupId: string,
  link: Omit<QuickLink, "slot">,
  slot?: number,
): XenStartConfig {
  if (findLink(config, link.id)) return config;
  if (inLinkGroup(config, groupId).items.length >= LINK_LIMIT)
    throw new EditError(`Quick links can hold up to ${LINK_LIMIT} links.`);
  return mapLinks(config, (items, id) => (id === groupId ? placeLinks([...items, { ...link, slot }]) : items));
}

/** Changes only what the person edited, so a new title from another tab survives a new address from this one. */
export function editLink(
  config: XenStartConfig,
  original: QuickLink,
  edited: Pick<QuickLink, "label" | "url" | "iconUrl" | "ownIcon">,
): XenStartConfig {
  if (!findLink(config, original.id)) throw new EditError("That link was removed in another tab.");
  const movedSite = edited.url !== original.url;
  return mapLinks(config, (items) =>
    items.map((link) =>
      link.id === original.id
        ? {
            ...link,
            ...(edited.label !== original.label && { label: edited.label }),
            ...(movedSite && { url: edited.url }),
            ...((movedSite || edited.iconUrl !== original.iconUrl) && {
              iconUrl: edited.iconUrl,
              ownIcon: edited.ownIcon,
            }),
          }
        : link,
    ),
  );
}

export const removeLink = (config: XenStartConfig, id: string): XenStartConfig =>
  mapLinks(config, (items) => items.filter((link) => link.id !== id));

/** Into a box of its own group or another one, trading places with the link that is there. */
export function moveLink(config: XenStartConfig, id: string, groupId: string, slot?: number): XenStartConfig {
  const from = linkGroups(config).find(({ items }) => items.some((link) => link.id === id));
  const link = from?.items.find((item) => item.id === id);
  if (!from || !link) throw new EditError("That link was removed in another tab.");
  const to = inLinkGroup(config, groupId);
  if (from === to && (slot === undefined || slot === link.slot)) return config;
  const there = to.items.find((item) => item.slot === slot);
  const moved = addLink(removeLink(there ? removeLink(config, there.id) : config, id), groupId, link, slot);
  return there ? addLink(moved, from.id, there, link.slot) : moved;
}

/** Links keep their row and column. The ones whose row or column goes away move to the first empty boxes. */
export function resizeLinks(
  config: XenStartConfig,
  groupId: string,
  size: Partial<Pick<WidgetOf<"links">, "columns" | "rows">>,
): XenStartConfig {
  const group = inLinkGroup(config, groupId);
  const { columns, rows } = { columns: group.columns, rows: Math.min(linkRows(group), MAX_LINK_ROWS), ...size };
  const items = group.items
    .toSorted((a, b) => a.slot - b.slot)
    .map((link) => {
      const [row, column] = [Math.floor(link.slot / group.columns), link.slot % group.columns];
      return { ...link, slot: row < rows && column < columns ? row * columns + column : undefined };
    });
  return editWidget(config, group, { columns, rows, items: placeLinks(items) });
}

/** Add an engine, or replace the one with the same id. */
export function saveEngine(config: XenStartConfig, engine: SearchEngine): XenStartConfig {
  const { engines } = config;
  const problem = engineProblem(
    engine,
    engines.filter((other) => other.id !== engine.id),
  );
  if (problem) throw new EditError(problem);
  const exists = engines.some((other) => other.id === engine.id);
  return {
    ...config,
    engines: exists ? engines.map((other) => (other.id === engine.id ? engine : other)) : [...engines, engine],
  };
}

/** Search boxes that used it go back to Google. */
export const removeEngine = (config: XenStartConfig, id: string): XenStartConfig => ({
  ...mapWidgets(config, (widget) =>
    widget.type === "search" && widget.engine === id ? { ...widget, engine: "google" } : widget,
  ),
  engines: config.engines.filter((engine) => engine.id !== id),
});
