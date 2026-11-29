// The camera with its background blurred or replaced, made in the browser before it is sent. Loaded on its own (a dynamic
// import from CallContext) only once someone picks a background, so the call doesn't carry MediaPipe for everyone.
//
// camera track -> hidden <video> -> each frame drawn small and segmented by MediaPipe's selfie segmenter (on the graphics
// card where it can, otherwise the processor) -> the mask cuts the person out of the full-size frame -> drawn over the
// blurred frame or a picture on a canvas -> canvas.captureStream() is the track sent, in place of the camera's own.
//
// Everything is served from this site: the WebAssembly from the npm package (Vite copies it into /assets), the model from
// /models (public/models/README.md). Nothing is fetched from anyone else.
import { ImageSegmenter, type ImageSegmenterOptions } from "@mediapipe/tasks-vision";
import wasmLoaderPath from "@mediapipe/tasks-vision/vision_wasm_internal.js?url";
import wasmBinaryPath from "@mediapipe/tasks-vision/vision_wasm_internal.wasm?url";
import { coverRect, FrameGate, isMediapipeMetrics, MAX_BACKGROUND_FPS, maskAlpha, maskSize } from "./cameraBackground";

const MODEL_PATH = "/models/selfie_segmenter.tflite";

/** What goes behind the person: the camera's own picture blurred (by a share of its width), or a picture. */
export type BackgroundLook =
  { kind: "blur"; amount: number } | { kind: "image"; image: CanvasImageSource & { width: number; height: number } };

export interface BackgroundEffect {
  /**
   * Process this camera track and get the track to send. While attached it is the same track every time, so another
   * camera, or another background, needs no change to what is published.
   */
  attach(camera: MediaStreamTrack, look: BackgroundLook): MediaStreamTrack;
  /** The track being sent, while attached. */
  readonly output: MediaStreamTrack | null;
  /** Stop processing and end the track sent (the camera went off). */
  detach(): void;
  /** Let go of everything, the model too (the call ended). */
  close(): void;
}

async function createSegmenter(): Promise<ImageSegmenter> {
  const fileset = { wasmLoaderPath, wasmBinaryPath };
  const options = (delegate: "GPU" | "CPU"): ImageSegmenterOptions => ({
    baseOptions: { modelAssetPath: MODEL_PATH, delegate },
    runningMode: "VIDEO",
    outputCategoryMask: false,
    outputConfidenceMasks: true,
  });
  try {
    return await ImageSegmenter.createFromOptions(fileset, options("GPU"));
  } catch {
    return await ImageSegmenter.createFromOptions(fileset, options("CPU"));
  }
}

let metricsBlocked = false;

/**
 * MediaPipe sends Google metrics about how it is used (to odml.pa.googleapis.com, through fetch) and has no setting to
 * turn that off. Nothing of the picture is in them, but a call shouldn't talk to anyone else, so they are answered here
 * with an empty response and never leave the browser.
 */
function blockMetrics() {
  if (metricsBlocked || typeof window === "undefined" || typeof window.fetch !== "function") return;
  metricsBlocked = true;
  const original = window.fetch;
  window.fetch = function (input: RequestInfo | URL, init?: RequestInit) {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (isMediapipeMetrics(url)) return Promise.resolve(new Response(null, { status: 204 }));
    return original.call(this, input, init);
  };
}

/** Load the model. Rejects if it can't (the caller then sends the camera as it is). */
export async function createBackgroundEffect(onFail: (error: unknown) => void): Promise<BackgroundEffect> {
  blockMetrics();
  return new Effect(await createSegmenter(), onFail);
}

/**
 * A timer that keeps going in a background tab: the page's own timers slow to once a second (or a minute) there, which
 * would freeze the picture the others see. A worker's timers aren't held back like that.
 */
function backgroundTimer(): { after: (ms: number, fn: () => void) => () => void; close: () => void } {
  let worker: Worker | null = null;
  let url: string | null = null;
  const waiting = new Map<number, () => void>();
  let next = 0;
  try {
    url = URL.createObjectURL(
      new Blob(["onmessage=(e)=>setTimeout(()=>postMessage(e.data.id),e.data.ms)"], { type: "text/javascript" }),
    );
    worker = new Worker(url);
    worker.onmessage = (e: MessageEvent<number>) => {
      const fn = waiting.get(e.data);
      waiting.delete(e.data);
      fn?.();
    };
  } catch {
    worker = null;
  }
  return {
    after(ms, fn) {
      if (!worker) {
        const id = setTimeout(fn, ms);
        return () => clearTimeout(id);
      }
      const id = next++;
      waiting.set(id, fn);
      worker.postMessage({ id, ms });
      return () => waiting.delete(id);
    },
    close() {
      waiting.clear();
      worker?.terminate();
      if (url) URL.revokeObjectURL(url);
    },
  };
}

const canvasFilter = typeof CanvasRenderingContext2D !== "undefined" && "filter" in CanvasRenderingContext2D.prototype;

function canvas2d(width = 1, height = 1): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("No 2D canvas");
  return [canvas, ctx];
}

class Effect implements BackgroundEffect {
  private video = document.createElement("video");
  private small = canvas2d();
  private mask = canvas2d();
  private maskData = new ImageData(1, 1);
  private blurred = canvas2d();
  private person = canvas2d();
  private out = canvas2d();
  private camera: MediaStreamTrack | null = null;
  private look: BackgroundLook = { kind: "blur", amount: 0.02 };
  private track: MediaStreamTrack | null = null;
  private gate = new FrameGate(MAX_BACKGROUND_FPS);
  private running = false;
  private cancel: (() => void) | null = null;
  private lastStamp = 0;
  private failures = 0;
  private timer = backgroundTimer();

  constructor(
    private segmenter: ImageSegmenter,
    private onFail: (error: unknown) => void,
  ) {
    this.video.muted = true;
    this.video.playsInline = true;
    document.addEventListener("visibilitychange", this.reschedule);
  }

  get output() {
    return this.track;
  }

  attach(camera: MediaStreamTrack, look: BackgroundLook): MediaStreamTrack {
    this.look = look;
    if (this.camera !== camera) {
      this.camera = camera;
      const { width, height, frameRate } = camera.getSettings();
      if (width && height) this.resize(width, height);
      this.gate = new FrameGate(frameRate ?? MAX_BACKGROUND_FPS);
      // Until the first mask is ready the person is hidden too, so the room never shows unblurred.
      this.maskData.data.fill(0);
      this.video.srcObject = new MediaStream([camera]);
      void this.video.play().catch(() => undefined);
    }
    if (!this.track || this.track.readyState === "ended") {
      const fps = Math.min(this.camera.getSettings().frameRate ?? MAX_BACKGROUND_FPS, MAX_BACKGROUND_FPS);
      this.track = this.out[0].captureStream(fps).getVideoTracks()[0];
    }
    if (!this.running) {
      this.running = true;
      this.failures = 0;
      this.schedule();
    }
    return this.track;
  }

  detach() {
    this.running = false;
    this.cancel?.();
    this.cancel = null;
    this.track?.stop();
    this.track = null;
    this.camera = null;
    this.video.pause();
    this.video.srcObject = null;
  }

  close() {
    this.detach();
    document.removeEventListener("visibilitychange", this.reschedule);
    this.timer.close();
    try {
      this.segmenter.close();
    } catch {
      // Already gone.
    }
  }

  /** A frame arrives with each of the camera's frames while the tab shows, and on a timer while it is hidden. */
  private schedule() {
    if (!this.running) return;
    const video = this.video;
    if (document.visibilityState === "visible" && typeof video.requestVideoFrameCallback === "function") {
      const id = video.requestVideoFrameCallback(() => this.tick());
      this.cancel = () => video.cancelVideoFrameCallback(id);
    } else {
      this.cancel = this.timer.after(this.gate.interval(), () => this.tick());
    }
  }

  private reschedule = () => {
    if (!this.running) return;
    this.cancel?.();
    this.schedule();
  };

  private tick() {
    this.cancel = null;
    if (!this.running) return;
    try {
      this.frame();
      this.failures = 0;
    } catch (error) {
      // A few bad frames happen (a camera switching); many in a row means it has stopped working.
      if (++this.failures >= 10) {
        this.running = false;
        this.onFail(error);
        return;
      }
    }
    this.schedule();
  }

  private resize(width: number, height: number) {
    const [out] = this.out;
    if (out.width === width && out.height === height) return;
    out.width = width;
    out.height = height;
    this.person[0].width = width;
    this.person[0].height = height;
    const small = maskSize(width, height);
    this.small[0].width = small.width;
    this.small[0].height = small.height;
    this.mask[0].width = small.width;
    this.mask[0].height = small.height;
    this.maskData = new ImageData(small.width, small.height);
  }

  private frame() {
    const video = this.video;
    if (video.readyState < 2 || !video.videoWidth) return;
    const start = performance.now();
    if (!this.gate.ready(start)) return;
    this.resize(video.videoWidth, video.videoHeight);

    const [small, smallCtx] = this.small;
    smallCtx.drawImage(video, 0, 0, small.width, small.height);
    // MediaPipe wants each frame's time to be later than the last one's.
    const stamp = Math.max(Math.round(start), this.lastStamp + 1);
    this.lastStamp = stamp;
    this.segmenter.segmentForVideo(small, stamp, (result) => {
      const confidence = result.confidenceMasks?.[0];
      if (!confidence) return;
      if (confidence.width !== this.maskData.width || confidence.height !== this.maskData.height) {
        this.mask[0].width = confidence.width;
        this.mask[0].height = confidence.height;
        this.maskData = new ImageData(confidence.width, confidence.height);
      }
      maskAlpha(confidence.getAsFloat32Array(), this.maskData.data);
    });
    this.mask[1].putImageData(this.maskData, 0, 0);
    this.composite();
    this.gate.done(start, performance.now());
  }

  private composite() {
    const video = this.video;
    const [out, ctx] = this.out;
    const { width, height } = out;

    // The person: the frame, kept only where the mask says (its smooth scaling softens the edge).
    const [, person] = this.person;
    person.globalCompositeOperation = "copy";
    person.drawImage(video, 0, 0, width, height);
    person.globalCompositeOperation = "destination-in";
    person.drawImage(this.mask[0], 0, 0, width, height);

    ctx.globalCompositeOperation = "copy";
    const look = this.look;
    if (look.kind === "image") {
      const r = coverRect(look.image, out);
      ctx.drawImage(look.image, r.x, r.y, r.width, r.height);
    } else {
      // Blurred small and drawn back up: cheap, and where the canvas can't blur, the shrinking alone blurs it.
      const [blurred, bctx] = this.blurred;
      const scale = canvasFilter ? 0.25 : look.amount > 0.01 ? 0.04 : 0.08;
      const bw = Math.max(1, Math.round(width * scale));
      const bh = Math.max(1, Math.round(height * scale));
      if (blurred.width !== bw || blurred.height !== bh) {
        blurred.width = bw;
        blurred.height = bh;
      }
      if (canvasFilter) {
        const radius = look.amount * bw;
        // Drawn a little larger than the canvas, so the blur doesn't darken the edges.
        bctx.filter = `blur(${radius.toFixed(1)}px)`;
        bctx.drawImage(video, -radius * 2, -radius * 2, bw + radius * 4, bh + radius * 4);
        bctx.filter = "none";
      } else {
        bctx.drawImage(video, 0, 0, bw, bh);
      }
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(blurred, 0, 0, width, height);
    }
    ctx.globalCompositeOperation = "source-over";
    ctx.drawImage(this.person[0], 0, 0);
  }
}
