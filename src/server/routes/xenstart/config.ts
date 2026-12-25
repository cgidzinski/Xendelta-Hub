import { randomUUID } from "node:crypto";
import type { Application } from "express";
import type { z } from "zod";
import { MongoServerError } from "mongodb";
import {
  defaultXenStartConfig,
  newWidget,
  WIDGET_REGIONS,
  XENSTART_CONFLICT,
  type Widget,
  type WidgetLayout,
  type WidgetRegion,
  type XenStartConfig,
} from "@shared/xenstart";
import { authenticateToken } from "../../middleware/auth";
import { XenStart } from "../../models/xenstart";
import { realtime } from "../../realtime";
import { AppError, callerId } from "../../utils/http";
import { validate, xenStartConfigSchema } from "../../utils/validation";
import { processBackground, readBackgroundUpload } from "./background";
import { XENSTART_API } from "./shared";

const conflict = () => new AppError(409, XENSTART_CONFLICT);

type Saved<T extends Widget = Widget> = T extends Widget ? Pick<T, "id" | "type"> & Partial<T> : never;
/** What a document holds: the config, with the uploaded image kept apart from the background's settings. */
type Stored = Partial<Omit<XenStartConfig, "layout" | "background">> & {
  layout?: Partial<Record<WidgetRegion, Saved[]>>;
  background?: Partial<Omit<XenStartConfig["background"], "imageId">>;
  backgroundImage?: { id: string };
};
const projection = { _id: 0, __v: 0, owner_id: 0, "backgroundImage.data": 0 };

/** The saved settings, with the default for anything saved before it existed. */
function configResponse({ backgroundImage, ...saved }: Stored): XenStartConfig {
  const defaults = defaultXenStartConfig();
  const { layout } = saved;
  const style = { ...defaults.style, ...saved.style };
  return {
    revision: saved.revision ?? defaults.revision,
    layout: layout
      ? (Object.fromEntries(
          WIDGET_REGIONS.map((region) => [
            region,
            (layout[region] ?? []).map((widget) => ({ ...newWidget(widget.type, widget.id), ...widget })),
          ]),
        ) as WidgetLayout)
      : defaults.layout,
    engines: saved.engines ?? defaults.engines,
    spacing: { ...defaults.spacing, ...saved.spacing },
    background: { ...defaults.background, ...saved.background, imageId: backgroundImage?.id ?? null },
    style: {
      ...style,
      card: { ...defaults.style.card, ...style.card },
      text: { ...defaults.style.text, ...style.text },
    },
  };
}

export function registerXenStartConfigRoutes(app: Application) {
  app.get(XENSTART_API, authenticateToken, async (req, res) => {
    const saved = await XenStart.findOne({ owner_id: callerId(req) }, projection).lean<Stored>();
    res.json({ status: true, message: "", data: saved ? configResponse(saved) : defaultXenStartConfig() });
  });

  app.put(XENSTART_API, authenticateToken, readBackgroundUpload, validate(xenStartConfigSchema), async (req, res) => {
    const owner_id = callerId(req);
    const { revision, background, ...config } = req.body as z.output<typeof xenStartConfigSchema>;
    const { imageId, ...backgroundSettings } = background;
    const image = req.file ? { id: randomUUID(), data: await processBackground(req.file.buffer) } : undefined;
    const next = {
      ...config,
      revision: revision + 1,
      background: { ...backgroundSettings, ...(image && { url: "" }) },
      ...(image && { backgroundImage: image }),
    };
    const clearImage = !image && (imageId === null || !!background.url);
    let data: XenStartConfig;
    if (revision === 0) {
      try {
        // Ensure the unique owner index is ready before concurrent first saves.
        await XenStart.init();
        await XenStart.create({ owner_id, ...next });
      } catch (error) {
        if (error instanceof MongoServerError && error.code === 11000) throw conflict();
        throw error;
      }
      data = configResponse(next);
    } else {
      const saved = await XenStart.findOneAndUpdate(
        { owner_id, revision },
        { $set: next, ...(clearImage && { $unset: { backgroundImage: 1 } }) },
        { new: true, projection },
      ).lean<Stored>();
      if (!saved) throw conflict();
      data = configResponse(saved);
    }
    realtime.toUsers([owner_id], "xenstart:update");
    res.json({ status: true, message: "Saved", data });
  });
}
