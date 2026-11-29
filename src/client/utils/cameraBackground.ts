// The camera background in a call (blurred, or swapped for a picture), kept apart from the browser so the choices can be
// tested: which backgrounds there are, how a remembered one is read back, whether this browser can do it at all, and how
// often a frame is worth processing. The work itself is in utils/backgroundEffect.ts, loaded only when it is turned on.

export const CAMERA_BACKGROUNDS = [
  "off",
  "blur-light",
  "blur-strong",
  "image-blue",
  "image-grey",
  "image-own",
] as const;

export type CameraBackground = (typeof CAMERA_BACKGROUNDS)[number];

/** A built-in picture, painted in code from the theme's colours. */
export type BackgroundPreset = "image-blue" | "image-grey";

export const BACKGROUND_LABELS: Record<CameraBackground, string> = {
  off: "None",
  "blur-light": "Light blur",
  "blur-strong": "Strong blur",
  "image-blue": "Blue",
  "image-grey": "Grey",
  "image-own": "Your picture",
};

export const isCameraBackground = (v: unknown): v is CameraBackground =>
  typeof v === "string" && (CAMERA_BACKGROUNDS as readonly string[]).includes(v);

/** How far the background is blurred, as a share of the picture's width (so it looks the same at any size). */
export function blurAmount(background: CameraBackground): number | null {
  if (background === "blur-light") return 0.008;
  if (background === "blur-strong") return 0.02;
  return null;
}

export const isPreset = (background: CameraBackground): background is BackgroundPreset =>
  background === "image-blue" || background === "image-grey";

/** What the browser offers, gathered once (see backgroundSupportOf). */
export interface BackgroundEnv {
  /** A canvas can be turned into a video track. */
  captureStream: boolean;
  /** WebGL, for the segmentation to run on the graphics card. */
  webgl: boolean;
  webAssembly: boolean;
  /** navigator.hardwareConcurrency, where known. */
  cores?: number;
  /** navigator.deviceMemory in GB (Chrome only), where known. */
  memoryGb?: number;
}

export type BackgroundSupport = "ok" | "unsupported" | "slow";

/** Whether the background can be changed here: not without the browser's parts, and not on a device too weak for it. */
export function backgroundSupportOf(env: BackgroundEnv): BackgroundSupport {
  if (!env.captureStream || !env.webgl || !env.webAssembly) return "unsupported";
  if ((env.cores !== undefined && env.cores > 0 && env.cores <= 2) || (env.memoryGb !== undefined && env.memoryGb < 2))
    return "slow";
  return "ok";
}

let detected: BackgroundSupport | undefined;

/** backgroundSupportOf for this browser. It opens (and closes) a WebGL context the first time, so it is remembered. */
export function backgroundSupport(): BackgroundSupport {
  if (detected) return detected;
  if (typeof document === "undefined" || typeof HTMLCanvasElement === "undefined") return "unsupported";
  let webgl: boolean;
  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2") ?? canvas.getContext("webgl");
    webgl = !!gl;
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
  } catch {
    webgl = false;
  }
  const nav = navigator as Navigator & { deviceMemory?: number };
  detected = backgroundSupportOf({
    captureStream: typeof HTMLCanvasElement.prototype.captureStream === "function",
    webgl,
    webAssembly: typeof WebAssembly === "object",
    cores: nav.hardwareConcurrency,
    memoryGb: nav.deviceMemory,
  });
  return detected;
}

/** The most frames a second the background is worked out for, whatever the camera sends. */
export const MAX_BACKGROUND_FPS = 30;
/** The fewest it drops to on a slow device (below this the picture looks broken rather than slow). */
export const MIN_BACKGROUND_FPS = 8;

/**
 * Decides which camera frames to process. It never goes faster than the camera (or MAX_BACKGROUND_FPS), and when a frame
 * takes long to process it waits about as long again before the next one, so the call itself keeps half of the time.
 */
export class FrameGate {
  private last = -Infinity;
  private cost = 0;
  private readonly fastest: number;

  constructor(fps: number) {
    const capped = Math.min(Math.max(fps || MAX_BACKGROUND_FPS, 1), MAX_BACKGROUND_FPS);
    this.fastest = 1000 / capped;
  }

  /** The time to leave between frames now, in ms. */
  interval(): number {
    return Math.min(Math.max(this.fastest, this.cost * 2), 1000 / MIN_BACKGROUND_FPS);
  }

  /** Whether the frame arriving at `now` (ms) should be processed. A few ms early still counts, as frames jitter. */
  ready(now: number): boolean {
    return now - this.last >= this.interval() - 4;
  }

  /** A frame was processed from `start` to `end` (ms). */
  done(start: number, end: number) {
    this.last = start;
    const took = Math.max(0, end - start);
    // A moving average, so one slow frame (a garbage collection) doesn't halve the frame rate.
    this.cost = this.cost === 0 ? took : this.cost * 0.8 + took * 0.2;
  }
}

/**
 * The segmentation's confidence (0 to 1 that a pixel is the person) as the alpha of a mask, eased a little towards the
 * previous frame's so the edge doesn't flicker. Below `low` is background, above `high` is the person.
 */
export function maskAlpha(confidence: ArrayLike<number>, out: Uint8ClampedArray, low = 0.25, high = 0.75) {
  const span = high - low;
  for (let i = 0; i < confidence.length; i++) {
    const t = Math.min(1, Math.max(0, (confidence[i] - low) / span));
    const eased = t * t * (3 - 2 * t);
    const previous = out[i * 4 + 3];
    out[i * 4 + 3] = previous * 0.35 + eased * 255 * 0.65;
  }
}

/** Where to draw a picture so it covers a frame, cropping what overflows (CSS's object-fit: cover). */
export function coverRect(
  source: { width: number; height: number },
  frame: { width: number; height: number },
): { x: number; y: number; width: number; height: number } {
  if (source.width <= 0 || source.height <= 0) return { x: 0, y: 0, width: frame.width, height: frame.height };
  const scale = Math.max(frame.width / source.width, frame.height / source.height);
  const width = source.width * scale;
  const height = source.height * scale;
  return { x: (frame.width - width) / 2, y: (frame.height - height) / 2, width, height };
}

/** Whether a request is MediaPipe's usage metrics for Google (which backgroundEffect drops). */
export function isMediapipeMetrics(url: string): boolean {
  try {
    return new URL(url, "http://localhost").hostname === "odml.pa.googleapis.com";
  } catch {
    return false;
  }
}

/** The size to run the segmentation at: small (the model works at 256 px), keeping the camera's shape. */
export function maskSize(width: number, height: number, longest = 256): { width: number; height: number } {
  if (width <= 0 || height <= 0) return { width: longest, height: longest };
  const scale = Math.min(1, longest / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}
