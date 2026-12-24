// XenStart settings move into groups (#563). `links` was the list itself, with its grid under `appearance` and its tile
// size at the top level; `sections` and `appearance.showClock` were from before widgets had a `layout`, which is now
// always there. Search engines are stored by id ("google") instead of by name.
//
// The revision goes up with the shape. Deploys migrate before the server restarts, and a tab still open from before then
// has its next save refused as out of date instead of writing the old shape over the new one.
//
// Both directions skip documents already in the shape they produce, so a stopped run can be repeated. `down` loses what
// the old shape can't hold: styles, clock seconds and date, the background dim, custom engines and the added built-in ones.
import type { Connection } from "mongoose";

const COLLECTION = "xenstarts";
const ENGINE_IDS: Record<string, string> = { Google: "google", DuckDuckGo: "duckduckgo", Bing: "bing" };
const HUB_SECTIONS = ["pinned", "attention", "activity"];
/** Never read the uploaded image: it is up to several MB and doesn't change. */
const projection = { "backgroundImage.data": 0 };

export async function up(connection: Connection): Promise<void> {
  const collection = connection.collection(COLLECTION);
  for await (const doc of collection.find({ search: { $exists: false } }, { projection })) {
    const appearance = doc.appearance ?? {};
    const sections: string[] = doc.sections ?? [];
    const layout = doc.layout ?? {
      top: [],
      center: appearance.showClock ? ["clock", "search", "links"] : ["search", "links"],
      left: [],
      right: [],
      bottom: HUB_SECTIONS.filter((widget) => sections.includes(widget)),
    };
    await collection.updateOne(
      // Matching the revision skips a page saved while this runs; running it again picks that one up.
      { _id: doc._id, revision: doc.revision, search: { $exists: false } },
      {
        $set: {
          layout,
          regionStyles: doc.regionStyles ?? {},
          search: {
            engine: ENGINE_IDS[doc.engine] ?? "google",
            custom: [],
            switcher: true,
            keywords: true,
            newTab: false,
          },
          links: {
            items: doc.links ?? [],
            rows: appearance.rows ?? 2,
            columns: appearance.columns ?? 6,
            tileSize: doc.linkTileSize ?? "medium",
          },
          clock: { format: doc.clockFormat ?? "locale", size: doc.clockSize ?? "medium", seconds: true, date: false },
          background: { url: appearance.backgroundUrl ?? "", fit: doc.backgroundFit ?? "cover", dim: 72 },
        },
        $inc: { revision: 1 },
        $unset: {
          engine: "",
          sections: "",
          appearance: "",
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
  for await (const doc of collection.find({ search: { $exists: true } }, { projection })) {
    const placed = Object.values(doc.layout as Record<string, string[]>).flat();
    const engine = Object.keys(ENGINE_IDS).find((name) => ENGINE_IDS[name] === doc.search.engine) ?? "Google";
    await collection.updateOne(
      { _id: doc._id, revision: doc.revision, search: { $exists: true } },
      {
        $set: {
          links: doc.links.items,
          engine,
          sections: HUB_SECTIONS.filter((widget) => placed.includes(widget)),
          appearance: {
            rows: doc.links.rows,
            columns: doc.links.columns,
            backgroundUrl: doc.background.url,
            showClock: placed.includes("clock"),
          },
          clockFormat: doc.clock.format,
          clockSize: doc.clock.size,
          linkTileSize: doc.links.tileSize,
          backgroundFit: doc.background.fit,
        },
        $inc: { revision: 1 },
        $unset: { search: "", clock: "", background: "", style: "" },
      },
    );
  }
}
