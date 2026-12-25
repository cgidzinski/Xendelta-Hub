import { pipeline } from "node:stream/promises";
import type { Application, RequestHandler } from "express";
import multer from "multer";
import sharp from "sharp";
import { BACKGROUND_UPLOAD_LIMIT } from "@shared/xenstart";
import { authenticateToken } from "../../middleware/auth";
import { FileRecord } from "../../models/fileRecord";
import { XenStart } from "../../models/xenstart";
import { privateStore } from "../../storage";
import { AppError, callerId } from "../../utils/http";
import { validateParams, xenStartBackgroundParams } from "../../utils/validation";
import { XENSTART_API } from "./shared";

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: BACKGROUND_UPLOAD_LIMIT, files: 1, fields: 1 },
}).single("background");

/** Reads a settings save that carries a background image; a plain JSON save passes straight through. */
export const readBackgroundUpload: RequestHandler = (req, res, next) => {
  if (!req.is("multipart/form-data")) return next();
  upload(req, res, (error: unknown) => {
    if (error instanceof multer.MulterError && error.code === "LIMIT_FILE_SIZE")
      return next(new AppError(413, "Choose a background image under 10 MB."));
    if (error || !req.file) return next(new AppError(400, "Choose a background image."));
    try {
      req.body = JSON.parse(req.body.config);
    } catch {
      return next(new AppError(400, "Invalid XenStart settings."));
    }
    next();
  });
};

export async function processBackground(buffer: Buffer) {
  try {
    const image = sharp(buffer, { limitInputPixels: 40_000_000 });
    const { format } = await image.metadata();
    if (!format || !["jpeg", "png", "webp", "gif", "avif", "heif"].includes(format)) throw new Error();
    return await image.rotate().resize(1920, 1920, { fit: "inside", withoutEnlargement: true }).webp().toBuffer();
  } catch {
    throw new AppError(400, "Choose a supported image: JPEG, PNG, WebP, GIF or AVIF.");
  }
}

export function registerXenStartBackgroundRoutes(app: Application) {
  app.get(
    `${XENSTART_API}/background/:imageId`,
    authenticateToken,
    validateParams(xenStartBackgroundParams),
    async (req, res) => {
      const { imageId } = req.params;
      const used = await XenStart.exists({ owner_id: callerId(req), backgroundFile: imageId });
      const file = used && (await FileRecord.findById(imageId, "key").lean());
      if (!file) throw new AppError(404, "Background image not found.");
      const image = await privateStore.read(file.key);
      // Every upload gets a new id, so what this address returns never changes.
      res.set("Cache-Control", "private, max-age=31536000, immutable").type("image/webp");
      await pipeline(image, res);
    },
  );
}
