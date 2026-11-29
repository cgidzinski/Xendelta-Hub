// The pictures that can go behind you in a call: two plain ones painted from the theme, and one of your own. Your own is
// kept only in this browser (IndexedDB), made smaller first; it is never uploaded.
import { alpha, type Palette } from "@mui/material/styles";
import type { BackgroundPreset } from "./cameraBackground";

const WIDTH = 1280;
const HEIGHT = 720;

/** A built-in background: a soft gradient in the theme's colours. */
export function paintPreset(preset: BackgroundPreset, palette: Palette): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  const [from, to] =
    preset === "image-blue" ? [palette.primary.dark, palette.primary.light] : [palette.grey[800], palette.grey[500]];
  const gradient = ctx.createLinearGradient(0, HEIGHT, WIDTH, 0);
  gradient.addColorStop(0, from);
  gradient.addColorStop(1, to);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  // A faint light from above, so it reads as a room rather than a flat card.
  const glow = ctx.createRadialGradient(WIDTH * 0.7, 0, 0, WIDTH * 0.7, 0, WIDTH * 0.8);
  glow.addColorStop(0, alpha(palette.common.white, 0.18));
  glow.addColorStop(1, alpha(palette.common.white, 0));
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  return canvas;
}

const DB_NAME = "xendelta-call";
const STORE = "background";
const KEY = "own";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const request = work(db.transaction(STORE, mode).objectStore(STORE));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  } finally {
    db.close();
  }
}

// Kept for the page's life as well, so a browser that won't store it (a private window) still uses it until it closes.
let ownPicture: Blob | null | undefined;

/** Your own background picture, or null if there isn't one. */
export async function loadOwnPicture(): Promise<Blob | null> {
  if (ownPicture !== undefined) return ownPicture;
  try {
    const stored = await run<unknown>("readonly", (store) => store.get(KEY));
    ownPicture = stored instanceof Blob ? stored : null;
  } catch {
    ownPicture = null;
  }
  return ownPicture;
}

/** Make a chosen image the background picture: at most 1280 x 720, as a JPEG. Rejects if it isn't an image. */
export async function saveOwnPicture(file: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, WIDTH / bitmap.width, HEIGHT / bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Couldn't read that picture"))), "image/jpeg", 0.85),
  );
  ownPicture = blob;
  await run("readwrite", (store) => store.put(blob, KEY)).catch(() => undefined);
  return blob;
}
