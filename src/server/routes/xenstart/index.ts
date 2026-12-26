import type { Application } from "express";
import { registerXenStartBackgroundRoutes } from "./background";
import { registerXenStartBookmarkRoutes } from "./bookmark";
import { registerXenStartConfigRoutes } from "./config";

/** XenStart: one saved start page per person. */
export default function registerXenStart(app: Application) {
  registerXenStartConfigRoutes(app);
  registerXenStartBookmarkRoutes(app);
  registerXenStartBackgroundRoutes(app);
}
