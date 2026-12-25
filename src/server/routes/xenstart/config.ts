import type { Application } from "express";
import type { z } from "zod";
import { MongoServerError } from "mongodb";
import {
  defaultXenStartConfig,
  newWidget,
  placeLinks,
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
import { removeBackground, storeBackground } from "../../utils/xenStartFiles";
import { processBackground, readBackgroundUpload } from "./background";
import { XENSTART_API } from "./shared";

const conflict = () => new AppError(409, XENSTART_CONFLICT);

type Saved<T extends Widget = Widget> = T extends Widget ? Pick<T, "id" | "type"> & Partial<T> : never;
/** What a document holds: the config, with the uploaded image's file kept apart from the background's settings. */
type Stored = Partial<Omit<XenStartConfig, "layout" | "background">> & {
  layout?: Partial<Record<WidgetRegion, Saved[]>>;
  background?: Partial<Omit<XenStartConfig["background"], "imageId">>;
  backgroundFile?: { toString(): string };
};
const projection = { _id: 0, __v: 0, owner_id: 0 };

/**
 * The settings `defaults` has, as they were saved. Any other a document still holds is left out, since a save with it
 * would be refused, and one it doesn't have yet gets its default.
 */
const known = <T extends object>(defaults: T, saved: Partial<T> = {}): T =>
  Object.fromEntries(Object.entries(defaults).map(([key, value]) => [key, saved[key as keyof T] ?? value])) as T;

/** The page as it was saved. */
function configResponse({ backgroundFile, layout, style, ...saved }: Stored): XenStartConfig {
  const defaults = defaultXenStartConfig();
  return {
    revision: saved.revision ?? defaults.revision,
    layout: layout
      ? (Object.fromEntries(
          WIDGET_REGIONS.map((region) => [
            region,
            (layout[region] ?? []).map((saved) => {
              const widget = known<Widget>(newWidget(saved.type, saved.id), saved);
              return widget.type === "links" ? { ...widget, items: placeLinks(widget.items) } : widget;
            }),
          ]),
        ) as WidgetLayout)
      : defaults.layout,
    engines: saved.engines ?? defaults.engines,
    spacing: known(defaults.spacing, saved.spacing),
    background: {
      ...known(defaults.background, saved.background),
      imageId: backgroundFile ? String(backgroundFile) : null,
    },
    style: {
      card: known(defaults.style.card, style?.card),
      text: known(defaults.style.text, style?.text),
      accent: style?.accent ?? defaults.style.accent,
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
    const image = req.file && (await storeBackground(owner_id, await processBackground(req.file.buffer)));
    const next = {
      ...config,
      revision: revision + 1,
      background: { ...backgroundSettings, ...(image && { url: "" }) },
      ...(image && { backgroundFile: image }),
    };
    const clearImage = !image && (imageId === null || !!background.url);
    /** The image the page had, if it keeps none or another one. */
    let unused: Stored["backgroundFile"];
    let data: XenStartConfig;
    try {
      if (revision === 0) {
        // Ensure the unique owner index is ready before concurrent first saves.
        await XenStart.init();
        await new XenStart().set({ owner_id, ...next }).save();
        data = configResponse(next);
      } else {
        const before = await XenStart.findOneAndUpdate(
          { owner_id, revision },
          { $set: next, ...(clearImage && { $unset: { backgroundFile: 1 } }) },
          { projection: { backgroundFile: 1 } },
        ).lean<Stored>();
        if (!before) throw conflict();
        const replaced = !!image || clearImage;
        if (replaced) unused = before.backgroundFile;
        data = configResponse({ ...(!replaced && { backgroundFile: before.backgroundFile }), ...next });
      }
    } catch (error) {
      if (image) await removeBackground(image);
      if (error instanceof MongoServerError && error.code === 11000) throw conflict();
      throw error;
    }
    if (unused) await removeBackground(unused);
    realtime.toUsers([owner_id], "xenstart:update");
    res.json({ status: true, message: "Saved", data });
  });
}
