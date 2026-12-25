// XenStart pages become a list of widgets per area, each with its own settings, so a page can have several of one type
// (#563). Until now an area held the names of its widgets, there was one of each, and their settings were spread over the
// document: `links` was the list itself, with its grid under `appearance` and its tile size at the top level.
//
// The height, alignment and space above each area (`regionStyles`) become spacers. The top and bottom areas used to share
// the height left on the page, which put the center in the middle; spacers that fill the center do that now. How much
// bigger one share was than another isn't kept. Links were on a grid with gaps and are now a list in the same order, so
// any that didn't fit their grid can be seen again.
//
// The revision goes up with the shape. Deploys migrate before the server restarts, and a tab still open from before then
// has its next save refused as out of date instead of writing the old shape over the new one.
//
// Both directions skip documents already in the shape they produce, so a stopped run can be repeated. `down` keeps the
// first widget of each type and loses what the old shape can't hold: the others, spacers, titles, styles, time zones,
// clock seconds and date, the background dim, custom engines and the added built-in ones.
import type { Connection } from "mongoose";

const COLLECTION = "xenstarts";
const REGIONS = ["top", "center", "left", "right", "bottom"] as const;
const ENGINE_IDS: Record<string, string> = { Google: "google", DuckDuckGo: "duckduckgo", Bing: "bing" };
const CLOCK_SIZES: Record<string, number> = { small: 32, medium: 64, large: 88 };
const HUB_SECTIONS = ["pinned", "attention", "activity"];
/** Never read the uploaded image: it is up to several MB and doesn't change. */
const projection = { "backgroundImage.data": 0 };

type Region = (typeof REGIONS)[number];
type Doc = Record<string, any>;
type RegionStyle = { height?: number | null; alignment?: "start" | "center" | "end"; paddingTop?: number };

/** Links keep the spot they were put in. The ones without a spot, or past the end of the grid, take the free ones. */
function linksInSpots(links: Doc[], size: number): Doc[] {
  const spots: Doc[] = [];
  const keeps = links.map((link) => link.slot < size && !spots[link.slot] && !!(spots[link.slot] = link));
  let free = 0;
  links.forEach((link, i) => {
    if (keeps[i]) return;
    while (spots[free]) free++;
    spots[free] = link;
  });
  return spots.flatMap((link, slot) => (link ? [{ ...link, slot }] : []));
}

/**
 * An earlier version of this change grouped the settings (`search`, `links`, `clock`, `background`) and ran on databases
 * used to try it out. This puts them where the original shape had them, next to what only that version could hold.
 */
function ungrouped(doc: Doc): Doc {
  if (!doc.search) return doc;
  const { search, links, clock, background } = doc;
  const { clock: clockStyle, tiles, ...style } = doc.style ?? {};
  return {
    ...doc,
    links: links?.items,
    engineId: search.engine,
    newTab: search.newTab,
    engines: (search.custom ?? []).map(({ id, name, url }: Doc) => ({ id, name, url })),
    appearance: { rows: links?.rows, columns: links?.columns, backgroundUrl: background?.url },
    linkTileSize: links?.tileSize,
    clockFormat: clock?.format,
    clockSize: clock?.size,
    seconds: clock?.seconds,
    date: clock?.date,
    backgroundFit: background?.fit,
    dim: background?.dim,
    ...(doc.style && { style }),
    clockFont: clockStyle?.font,
    clockWeight: clockStyle?.weight,
    labels: tiles?.labels,
    shape: tiles?.shape,
  };
}

/** There was one of each type, so its type can be its id. */
function toWidget(type: string, doc: Doc): Doc {
  const base = { id: type, type };
  if (type === "search")
    return { ...base, engine: doc.engineId ?? ENGINE_IDS[doc.engine] ?? "google", newTab: doc.newTab ?? false };
  if (type === "clock")
    return {
      ...base,
      title: "",
      timeZone: null,
      format: doc.clockFormat ?? "locale",
      seconds: doc.seconds ?? true,
      date: doc.date ?? false,
      size: CLOCK_SIZES[doc.clockSize] ?? CLOCK_SIZES.medium,
      font: doc.clockFont ?? "inherit",
      weight: doc.clockWeight ?? 500,
    };
  if (type === "links")
    return {
      ...base,
      title: "",
      items: linksInSpots(doc.links ?? [], (doc.appearance?.rows ?? 2) * (doc.appearance?.columns ?? 6)),
      columns: doc.appearance?.columns ?? 6,
      rows: doc.appearance?.rows ?? 2,
      tileSize: doc.linkTileSize ?? "medium",
      labels: doc.labels ?? true,
      shape: doc.shape ?? "rounded",
    };
  return { ...base, title: "" };
}

/** The spacers that put an area's widgets where its old height, alignment and space above did. */
function spacers(region: Region, styles: Partial<Record<Region, RegionStyle>>) {
  const style = (of: Region) => ({
    height: of === "top" || of === "bottom" ? 1 : null,
    alignment: of === "bottom" ? "end" : "start",
    paddingTop: 0,
    ...styles[of],
  });
  const { alignment, paddingTop, height } = style(region);
  const spacer = (where: string, settings: Doc) => ({
    id: `space-${where}-${region}`,
    type: "spacer",
    height: 40,
    fill: false,
    ...settings,
  });
  const fills =
    region === "center"
      ? {
          above: style("top").height !== null || (height !== null && alignment !== "start"),
          below: style("bottom").height !== null || (height !== null && alignment === "center"),
        }
      : region === "left" || region === "right"
        ? { above: alignment !== "start", below: alignment === "center" }
        : { above: false, below: false };
  return {
    before: [
      ...(fills.above ? [spacer("above", { fill: true })] : []),
      ...(paddingTop ? [spacer("extra", { height: paddingTop })] : []),
    ],
    after: fills.below ? [spacer("below", { fill: true })] : [],
  };
}

export async function up(connection: Connection): Promise<void> {
  const collection = connection.collection(COLLECTION);
  for await (const found of collection.find({ engines: { $exists: false } }, { projection })) {
    const doc = ungrouped(found);
    const appearance = doc.appearance ?? {};
    const sections: string[] = doc.sections ?? [];
    const names: Record<Region, string[]> = doc.layout ?? {
      top: [],
      center: appearance.showClock ? ["clock", "search", "links"] : ["search", "links"],
      left: [],
      right: [],
      bottom: HUB_SECTIONS.filter((widget) => sections.includes(widget)),
    };
    // Links live in their widget now, so ones whose widget was off the page have to be on it to be kept.
    const lostLinks = !!doc.links?.length && !REGIONS.some((region) => names[region]?.includes("links"));
    const layout = Object.fromEntries(
      REGIONS.map((region) => {
        const widgets = [...(names[region] ?? []), ...(lostLinks && region === "center" ? ["links"] : [])].map((type) =>
          toWidget(type, doc),
        );
        const { before, after } = spacers(region, doc.regionStyles ?? {});
        return [region, widgets.length ? [...before, ...widgets, ...after] : []];
      }),
    );
    await collection.updateOne(
      // Matching the revision skips a page saved while this runs; running it again picks that one up.
      { _id: doc._id, revision: doc.revision, engines: { $exists: false } },
      {
        $set: {
          layout,
          ...(doc.style && { style: doc.style }),
          engines: doc.engines ?? [],
          background: { url: appearance.backgroundUrl ?? "", fit: doc.backgroundFit ?? "cover", dim: doc.dim ?? 72 },
        },
        $inc: { revision: 1 },
        $unset: {
          links: "",
          engine: "",
          search: "",
          clock: "",
          sections: "",
          appearance: "",
          regionStyles: "",
          clockFormat: "",
          clockSize: "",
          linkTileSize: "",
          backgroundFit: "",
        },
      },
    );
  }
}

export async function down(connection: Connection): Promise<void> {
  const collection = connection.collection(COLLECTION);
  for await (const doc of collection.find({ engines: { $exists: true } }, { projection })) {
    const layout = {} as Record<Region, string[]>;
    const first: Record<string, Doc> = {};
    for (const region of REGIONS) {
      layout[region] = [];
      for (const widget of doc.layout[region] as Doc[]) {
        if (widget.type === "spacer" || first[widget.type]) continue;
        first[widget.type] = widget;
        layout[region].push(widget.type);
      }
    }
    const { clock, links, search } = first;
    // The old page had at most 36 links, on a grid of at most 6 by 6.
    const items: Doc[] = (links?.items ?? []).slice(0, 36);
    const columns = Math.min(links?.columns ?? 6, 6);
    const fits = links?.columns === columns && items.every(({ slot }) => slot < columns * 6);
    const placed = items.map((link, index) => ({ ...link, slot: fits ? link.slot : index }));
    const used = Math.max(0, ...placed.map(({ slot }) => slot + 1));
    const clockSize = Object.keys(CLOCK_SIZES).find((size) => clock && clock.size <= CLOCK_SIZES[size]);
    await collection.updateOne(
      { _id: doc._id, revision: doc.revision, engines: { $exists: true } },
      {
        $set: {
          layout,
          regionStyles: {},
          links: placed,
          engine: Object.keys(ENGINE_IDS).find((name) => ENGINE_IDS[name] === search?.engine) ?? "Google",
          sections: HUB_SECTIONS.filter((widget) => first[widget]),
          appearance: {
            rows: Math.min(Math.max(Math.ceil(used / columns), links?.rows ?? 2, 2), 6),
            columns,
            backgroundUrl: doc.background?.url ?? "",
            showClock: !!clock,
          },
          clockFormat: clock?.format ?? "locale",
          clockSize: clock ? (clockSize ?? "large") : "medium",
          linkTileSize: links?.tileSize ?? "medium",
          backgroundFit: doc.background?.fit ?? "cover",
        },
        $inc: { revision: 1 },
        $unset: { engines: "", spacing: "", background: "", style: "" },
      },
    );
  }
}
