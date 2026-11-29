/**
 * Server-side constants
 */

// Re-export sub-app constants
export { MAX_XENDRIVE_SIZE, XENDRIVE_CHUNK_SIZE } from "./xendrive";

export { MAX_RECIPAINT_ASSET_SIZE } from "./recipaint";

export { MAX_BLOG_ASSET_SIZE } from "./blog";

export {
  SYSTEM_FLAGS,
  STARTER_CATEGORIES,
  FLAG_UNCATEGORISED,
  FLAG_POSSIBLE_DUPLICATE,
  FLAG_NEEDS_REVIEW,
  FLAG_IGNORED,
  FLAG_OFF_BUDGET,
  isSystemFlag,
} from "./xenbudget";

// File upload limits
export const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB in bytes (for avatars)
export const MAX_XENSPLIT_IMAGE_SIZE = 10 * 1024 * 1024; // 10MB per expense image
export const MAX_XENSPLIT_IMAGES_PER_EXPENSE = 10;
export const MAX_XENBUDGET_IMAGE_SIZE = 10 * 1024 * 1024; // 10MB per item image
export const MAX_XENBUDGET_IMAGES_PER_ITEM = 10;
export const MAX_XENKITCHEN_IMAGE_SIZE = 15 * 1024 * 1024; // 15MB per photo (resized on upload)
export const MAX_XENKITCHEN_IMAGES = 10;
export const MAX_XENNOTE_IMAGE_SIZE = 15 * 1024 * 1024; // 15MB per photo (resized on upload)
export const MAX_XENROUTINE_IMAGE_SIZE = 15 * 1024 * 1024; // 15MB per photo (resized on upload)
export const MAX_XENROUTINE_IMAGES = 5; // photos on one "done" entry
export const MAX_XENFORMS_IMAGE_SIZE = 15 * 1024 * 1024; // 15MB per picture (resized on upload)
export const MAX_XENFORMS_IMAGES = 50; // pictures in one form, header included

// Image processing constants
export const AVATAR_WIDTH = 500;
export const AVATAR_HEIGHT = 500;
export const AVATAR_QUALITY = 90;
export const AVATAR_COMPRESSION_LEVEL = 9;

// Allowed MIME types for images
export const ALLOWED_IMAGE_MIMES = ["image/jpeg", "image/png", "image/gif", "image/heic", "image/heif"] as const;

// Validation limits
export const VALIDATION_LIMITS = {
  USERNAME_MIN: 3,
  USERNAME_MAX: 50,
  EMAIL_MAX: 255,
  PASSWORD_MIN: 8,
  PASSWORD_MAX: 128,
} as const;

// Timeout values (in milliseconds)
export const TIMEOUTS = {
  NOTIFICATION_DELAY: 300,
} as const;
