import { randomUUID } from "node:crypto";
import type { Application } from "express";
import type { z } from "zod";
import { MongoServerError } from "mongodb";
import {
  DEFAULT_APPEARANCE,
  REGION_HEIGHT_SHARES,
  type RegionStyles,
  type RegionStyle,
  withRegionStyle,
  HUB_SECTIONS,
  WIDGET_REGIONS,
  defaultXenStartConfig,
  type XenStartAppearance,
  type XenStartConfig,
} from "@shared/xenstart";
import { authenticateToken } from "../../middleware/auth";
import { XenStart } from "../../models/xenstart";
import { realtime } from "../../realtime";
import { AppError, callerId } from "../../utils/http";
import { validate, xenStartConfigSchema } from "../../utils/validation";
import { processBackground, readBackgroundUpload } from "./background";
import { XENSTART_API } from "./shared";

const conflict = () => new AppError(409, "XenStart changed in another tab. Review the latest settings and try again.");

const projection = {
  _id: 0,
  links: 1,
  engine: 1,
  sections: 1,
  revision: 1,
  appearance: 1,
  layout: 1,
  clockFormat: 1,
  clockSize: 1,
  linkTileSize: 1,
  backgroundFit: 1,
  "backgroundImage.id": 1,
  regionStyles: 1,
};

function configResponse({
  links,
  engine,
  sections,
  revision,
  appearance,
  layout,
  clockFormat,
  clockSize,
  linkTileSize,
  backgroundFit,
  backgroundImage,
  regionStyles,
}: Pick<XenStartConfig, "engine" | "sections" | "revision"> & {
  links: Array<
    Omit<XenStartConfig["links"][number], "iconUrl" | "slot"> & { iconUrl?: string | null; slot?: number | null }
  >;
  regionStyles?: Partial<
    Record<
      (typeof WIDGET_REGIONS)[number],
      { height?: number | null; alignment?: RegionStyle["alignment"] | null; paddingTop?: number | null } | null
    >
  > | null;
  clockFormat?: XenStartConfig["clockFormat"] | null;
  clockSize?: XenStartConfig["clockSize"] | null;
  linkTileSize?: XenStartConfig["linkTileSize"] | null;
  backgroundFit?: XenStartConfig["backgroundFit"] | null;
  backgroundImage?: { id?: string | null } | null;
  layout?: XenStartConfig["layout"] | null;
  appearance?: { [K in keyof XenStartAppearance]?: XenStartAppearance[K] | null } | null;
}): XenStartConfig {
  const widgets = layout && WIDGET_REGIONS.flatMap((region) => layout[region]);
  let styles: RegionStyles | undefined;
  if (regionStyles) {
    styles = {};
    for (const region of WIDGET_REGIONS) {
      const style = regionStyles[region];
      if (!style) continue;
      const { height, alignment, paddingTop } = style;
      styles = withRegionStyle(styles, region, {
        height: height === null ? null : REGION_HEIGHT_SHARES.find((share) => share === height),
        alignment: alignment ?? undefined,
        paddingTop: paddingTop ?? undefined,
      });
    }
  }
  return {
    links: links.map(({ id, label, url, iconUrl, slot }) => ({
      id,
      label,
      url,
      ...(iconUrl && { iconUrl }),
      ...(slot != null && { slot }),
    })),
    engine,
    sections: widgets ? HUB_SECTIONS.filter((widget) => widgets.includes(widget)) : sections,
    revision,
    ...(layout && { layout }),
    ...(styles && { regionStyles: styles }),
    ...(clockFormat && { clockFormat }),
    ...(clockSize && { clockSize }),
    ...(linkTileSize && { linkTileSize }),
    ...(backgroundFit && { backgroundFit }),
    ...(backgroundImage?.id && { backgroundImageId: backgroundImage.id }),
    appearance: {
      rows: appearance?.rows ?? DEFAULT_APPEARANCE.rows,
      columns: appearance?.columns ?? DEFAULT_APPEARANCE.columns,
      backgroundUrl: appearance?.backgroundUrl ?? DEFAULT_APPEARANCE.backgroundUrl,
      showClock: widgets?.includes("clock") ?? appearance?.showClock ?? DEFAULT_APPEARANCE.showClock,
    },
  };
}

export function registerXenStartConfigRoutes(app: Application) {
  app.get(XENSTART_API, authenticateToken, async (req, res) => {
    const saved = await XenStart.findOne({ owner_id: callerId(req) }, projection).lean();
    res.json({ status: true, message: "", data: saved ? configResponse(saved) : defaultXenStartConfig() });
  });

  app.put(XENSTART_API, authenticateToken, readBackgroundUpload, validate(xenStartConfigSchema), async (req, res) => {
    const owner_id = callerId(req);
    const { revision, backgroundImageId, ...config } = req.body as z.output<typeof xenStartConfigSchema>;
    const backgroundImage = req.file ? { id: randomUUID(), data: await processBackground(req.file.buffer) } : undefined;
    const next = {
      ...config,
      revision: revision + 1,
      ...(backgroundImage && {
        backgroundImage,
        appearance: { ...(config.appearance ?? DEFAULT_APPEARANCE), backgroundUrl: "" },
      }),
    };
    const clearImage = !backgroundImage && (backgroundImageId === null || !!config.appearance?.backgroundUrl);
    let data = configResponse(next);
    if (revision === 0) {
      try {
        // Ensure the unique owner index is ready before concurrent first saves.
        await XenStart.init();
        await XenStart.create({ owner_id, ...next });
      } catch (error) {
        if (error instanceof MongoServerError && error.code === 11000) throw conflict();
        throw error;
      }
    } else {
      const saved = await XenStart.findOneAndUpdate(
        { owner_id, revision },
        { $set: next, ...(clearImage && { $unset: { backgroundImage: 1 } }) },
        { new: true, projection },
      ).lean();
      if (!saved) throw conflict();
      data = configResponse(saved);
    }
    realtime.toUsers([owner_id], "xenstart:update");
    res.json({ status: true, message: "Saved", data });
  });
}
