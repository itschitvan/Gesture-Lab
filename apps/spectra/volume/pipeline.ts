import { Search, restore } from "./search.ts";
import js from "@mediapipe/tasks-vision/vision_wasm_module_internal.js?url";
import wasm from "@mediapipe/tasks-vision/vision_wasm_module_internal.wasm?url";
import type { Observation } from "./tracking.ts";
export type Result = Observation & {
  faceCrop: boolean;
  handCrop: boolean;
  handMs: number;
  faceMs: number;
};
type Task = "hand" | "face";
type Delegate = "GPU" | "CPU";

// One worker per task avoids serialising the two model invocations. The
// coordinator admits one immutable source frame and never queues camera frames.
class TaskWorker {
  private worker?: Worker;
  private kind: Task = "hand";
  private warm = false;
  private accept?: (value: Partial<Result>) => void;
  private reject?: (e: Error) => void;
  start(kind: Task, delegate: Delegate) {
    this.kind = kind;
    this.warm = false;
    const w = (this.worker = new Worker(
      new URL("./vision.worker.ts", import.meta.url),
      { type: "module" },
    ));
    w.onerror = (e) => this.reject?.(Error(e.message));
    w.onmessage = ({ data }) =>
      data.error ? this.reject?.(Error(data.error)) : this.accept?.(data);
    const url = (path: string) => new URL(path, document.baseURI).href;
    return this.send(
      {
        kind,
        delegate,
        base: url(import.meta.env.BASE_URL),
        js: url(js),
        wasm: url(wasm),
      },
      90000,
    );
  }
  async detect(bitmap: ImageBitmap, t: number) {
    // The first frame also initializes MediaPipe kernels.
    const data = await this.send({ bitmap, t }, this.warm ? 10000 : 30000, [
      bitmap,
    ]);
    this.warm = true;
    return data;
  }
  send(
    message: Record<string, unknown>,
    timeout: number,
    transfer: Transferable[] = [],
  ) {
    return new Promise<Partial<Result>>((resolve, reject) => {
      const timer = setTimeout(
        () =>
          reject(
            Error(
              this.kind +
                " tracker timed out. Check worker, WASM and model downloads and reload.",
            ),
          ),
        timeout,
      );
      this.accept = (value) => {
        clearTimeout(timer);
        resolve(value);
      };
      this.reject = (e) => {
        clearTimeout(timer);
        reject(
          Error(
            this.kind +
              " tracker failed. Check worker, WASM and " +
              this.kind +
              ".task downloads and reload.",
            { cause: e },
          ),
        );
      };
      this.worker!.postMessage(message, transfer);
    });
  }
  stop() {
    this.reject?.(Error("Stopped"));
    this.worker?.terminate();
    this.worker = undefined;
  }
}
export { Scheduler } from "./scheduler.ts";
export class Pipeline {
  private hands = new TaskWorker();
  private face = new TaskWorker();
  private stopped = false;
  private faceSearch = new Search();
  private handSearch = new Search();
  private croppedHands = 0;
  recovered = false;
  delegate: Delegate = "CPU";
  private inFlight = false;
  async start(preferGPU: boolean) {
    if (this.delegate === "GPU" && !preferGPU) this.recovered = true;
    this.delegate = preferGPU ? "GPU" : "CPU";
    try {
      await Promise.all([
        this.hands.start("hand", this.delegate),
        this.face.start("face", this.delegate),
      ]);
    } catch (e) {
      if (this.stopped || !preferGPU) throw e;
      this.hands.stop();
      this.face.stop();
      await this.start(false);
    }
  }
  stop() {
    this.stopped = true;
    this.hands.stop();
    this.face.stop();
  }
  async process(
    frame: HTMLCanvasElement,
    t: number,
    quality: number,
    focus?: { x: number; y: number },
  ): Promise<Result> {
    if (this.stopped || this.inFlight) throw Error("Tracker unavailable");
    this.inFlight = true;
    try {
      const head = this.faceSearch.next(
        frame,
        focus ?? { x: frame.width / 2, y: frame.height / 2 },
      );
      // Recheck the full field for a second hand after a crop hit.
      // The face tracker can keep its single successful region.
      const palm = this.handSearch.next(
        frame,
        this.croppedHands >= 12 ? undefined : focus,
      );
      const task = async (worker: TaskWorker, crop: typeof head) => {
        const { x, y, w, h } = crop;
        const k = Math.min(1, quality / Math.max(w, h));
        const bitmap = await createImageBitmap(frame, x, y, w, h, {
          resizeWidth: Math.round(w * k),
          resizeHeight: Math.round(h * k),
          resizeQuality: "low",
        });
        if (this.stopped) {
          bitmap.close();
          throw Error("Stopped");
        }
        return worker.detect(bitmap, t);
      };
      const [h, f] = await Promise.all([
        task(this.hands, palm),
        task(this.face, head),
      ]);
      if (h.t !== t || f.t !== t) throw Error("Mismatched camera frames");
      if (!h.hands || !h.sides || !h.scores)
        throw Error("Hand tracker returned incomplete data.");
      if (f.face && (f.face.length < 468 || f.matrix?.length !== 16))
        throw Error(
          "Face tracker returned no usable pose. Check the face model version.",
        );
      this.faceSearch.observe(head, !!f.face);
      this.handSearch.observe(palm, h.hands.length > 0);
      const handCrop = palm.w !== frame.width || palm.h !== frame.height;
      this.croppedHands =
        handCrop && h.hands.length ? this.croppedHands + 1 : 0;
      if (f.face) f.face = restore(f.face, head, frame);
      h.hands = h.hands.map((points) => restore(points, palm, frame));
      return {
        ...h,
        ...f,
        faceCrop: head.w !== frame.width || head.h !== frame.height,
        handCrop,
      } as Result;
    } catch (e) {
      if (this.stopped || this.delegate === "CPU") throw e;
      this.hands.stop();
      this.face.stop();
      await this.start(false);
      this.inFlight = false;
      return await this.process(frame, t, quality, focus);
    } finally {
      this.inFlight = false;
    }
  }
}
export function hardwareDelegate() {
  try {
    const gl = new OffscreenCanvas(2, 2).getContext("webgl2");
    const info = gl?.getExtension("WEBGL_debug_renderer_info");
    const device = info
      ? String(gl!.getParameter(info.UNMASKED_RENDERER_WEBGL))
      : "";
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
    return !!device && !/swiftshader|llvmpipe|software/i.test(device);
  } catch {
    return false;
  }
}
