import type { Detection } from "./tracking.ts";
type Result = { image: ImageBitmap; detections: Detection[]; ms: number };
export async function engine(signal: AbortSignal) {
  const base = new URL(import.meta.env.BASE_URL, location.href).href;
  let worker: Worker | undefined;
  try {
    if (typeof OffscreenCanvas === "undefined")
      throw Error("No OffscreenCanvas");
    const thread = (worker = new Worker(
      new URL("./inference.worker.ts", import.meta.url),
      { type: "module" },
    ));
    let active = false;
    const request = (image?: ImageBitmap, time?: number) =>
      new Promise<Result>((resolve, reject) => {
        signal.throwIfAborted();
        if (active) throw Error("Detector busy");
        active = true;
        const timer = setTimeout(
          () => finish(undefined, "Tracker timed out"),
          image ? 3500 : 30000,
        );
        const abort = () => finish(undefined, "Camera stopped");
        function finish(value?: Result, error?: string) {
          active = false;
          clearTimeout(timer);
          signal.removeEventListener("abort", abort);
          if (error) reject(Error(error));
          else resolve(value!);
        }
        signal.addEventListener("abort", abort, { once: true });
        thread.onerror = (e) => finish(undefined, e.message || "Worker failed");
        thread.onmessageerror = () =>
          finish(undefined, "Invalid tracker response");
        thread.onmessage = (e) => finish(e.data, e.data.error);
        try {
          if (image) thread.postMessage({ image, time }, [image]);
          else thread.postMessage({ base });
        } catch (e) {
          finish(undefined, String(e));
        }
      });
    signal.addEventListener("abort", () => thread.terminate(), { once: true });
    await request();
    return {
      backend: "Worker",
      detect: (image: ImageBitmap, time: number) => request(image, time),
    };
  } catch (e) {
    worker?.terminate();
    signal.throwIfAborted();
    console.warn("Using main-thread detector", e);
    const { detector } = await import("./detector.ts");
    const model = await detector(base);
    if (signal.aborted) {
      model.close();
      signal.throwIfAborted();
    }
    signal.addEventListener("abort", () => model.close(), { once: true });
    return {
      backend: "Main",
      async detect(image: ImageBitmap, time: number) {
        return { ...model.detect(image, time), image };
      },
    };
  }
}
