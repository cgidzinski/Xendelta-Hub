/**
 * Multer Configuration
 * File upload configuration for avatar and blog asset uploads
 * Uses memory storage since files are processed and uploaded directly to GCS
 */

import multer from "multer";
import { AppError } from "../utils/http";
import { CUSTOM_EMOJI_MAX_UPLOAD_BYTES, CUSTOM_EMOJI_MIMES } from "@shared/emoji";
import { MAX_ATTACHMENT_SIZE } from "@shared/xennote/pages";
import { Request } from "express";
import {
  MAX_FILE_SIZE,
  MAX_BLOG_ASSET_SIZE,
  MAX_RECIPAINT_ASSET_SIZE,
  MAX_XENSPLIT_IMAGE_SIZE,
  MAX_XENBUDGET_IMAGE_SIZE,
  MAX_XENKITCHEN_IMAGE_SIZE,
  MAX_XENNOTE_IMAGE_SIZE,
  MAX_XENROUTINE_IMAGE_SIZE,
  MAX_XENFORMS_IMAGE_SIZE,
  ALLOWED_IMAGE_MIMES,
} from "../constants";

// File filter function for images only
const imageFileFilter = function (_req: Request, file: Express.Multer.File, cb: multer.FileFilterCallback) {
  // Accept only image files
  if (ALLOWED_IMAGE_MIMES.includes(file.mimetype as (typeof ALLOWED_IMAGE_MIMES)[number])) {
    cb(null, true);
  } else {
    cb(new Error("Invalid file type. Only images are allowed."));
  }
};

// File filter function for all file types (for blog assets)
const allFileFilter = function (_req: Request, _file: Express.Multer.File, cb: multer.FileFilterCallback) {
  // Accept all file types for blog assets
  cb(null, true);
};

// Configured multer instance for avatars (memory storage)
export const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE,
  },
  fileFilter: imageFileFilter,
});

// Configured multer instance for blog assets (memory storage) - accepts all file types
export const uploadBlogAsset = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_BLOG_ASSET_SIZE,
  },
  fileFilter: allFileFilter,
});

// Configured multer instance for recipaint assets (memory storage) - accepts images only
export const uploadRecipaintAsset = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_RECIPAINT_ASSET_SIZE,
  },
  fileFilter: imageFileFilter,
});

// Configured multer instance for xensplit expense images (memory storage) - accepts images only
export const uploadXenSplitImages = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_XENSPLIT_IMAGE_SIZE,
  },
  fileFilter: imageFileFilter,
});

// Configured multer instance for xenbudget item images (memory storage) - accepts images only
export const uploadXenBudgetImages = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_XENBUDGET_IMAGE_SIZE,
  },
  fileFilter: imageFileFilter,
});

// Configured multer instance for xenkitchen photos (memory storage) - accepts images only.
// Photos are resized server-side before storage, so the limit is generous for phone cameras.
// Memory-storage multer for XenNote photos: images only, resized server-side before storage.
export const uploadXenNoteImages = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_XENNOTE_IMAGE_SIZE },
  fileFilter: (req, file, cb) => (file.mimetype === "image/webp" ? cb(null, true) : imageFileFilter(req, file, cb)),
});

// Memory-storage multer for files attached to a notebook page: any type, up to MAX_ATTACHMENT_SIZE each. Images are
// resized server-side before storage (routes/xennote/pageFiles.ts); everything else is stored as it came.
export const uploadXenNotePageFiles = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_ATTACHMENT_SIZE },
});

// Photos attached when marking a routine done: images only, resized server-side before storage.
export const uploadXenRoutineImages = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_XENROUTINE_IMAGE_SIZE },
  fileFilter: (req, file, cb) => (file.mimetype === "image/webp" ? cb(null, true) : imageFileFilter(req, file, cb)),
});

export const uploadXenKitchenImages = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_XENKITCHEN_IMAGE_SIZE,
  },
  fileFilter: (req, file, cb) => (file.mimetype === "image/webp" ? cb(null, true) : imageFileFilter(req, file, cb)),
});

// Custom emoji: a small picture, PNG, GIF or WebP only. A refusal is a 400 with a message, not a crash.
export const uploadEmoji = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: CUSTOM_EMOJI_MAX_UPLOAD_BYTES },
  fileFilter: (_req, file, cb) => {
    if ((CUSTOM_EMOJI_MIMES as readonly string[]).includes(file.mimetype)) cb(null, true);
    else cb(new AppError(400, "An emoji must be a PNG, GIF or WebP picture"));
  },
});

// Pictures in a form (the header and image blocks): images only, resized server-side before storage.
export const uploadXenFormsImages = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_XENFORMS_IMAGE_SIZE },
  fileFilter: (req, file, cb) => (file.mimetype === "image/webp" ? cb(null, true) : imageFileFilter(req, file, cb)),
});
