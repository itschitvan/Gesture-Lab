import { HandLandmarker } from "@mediapipe/tasks-vision";
let tracker, input, ctx;
// Lift shadows in the inference copy without changing the camera image.
function prepare(frame) {
  const scale = Math.min(1, 720 / Math.max(frame.width, frame.height));
  const w = Math.round(frame.width * scale),
    h = Math.round(frame.height * scale);
  if (input?.width !== w || input.height !== h) {
    input = new OffscreenCanvas(w, h);
    ctx = input.getContext("2d", { alpha: false });
  }
  ctx.drawImage(frame, 0, 0, w, h);
  ctx.save();
  ctx.globalCompositeOperation = "screen";
  ctx.globalAlpha = 0.72;
  ctx.drawImage(frame, 0, 0, w, h);
  ctx.restore();
  return input;
}
self.onmessage = async ({ data }) => {
  try {
    if (data.base) {
      const { base, delegate } = data;
      if (delegate === "GPU") {
        const gl = new OffscreenCanvas(1, 1).getContext("webgl2", {
          failIfMajorPerformanceCaveat: true,
        });
        const ext = gl?.getExtension("WEBGL_debug_renderer_info");
        const software =
          ext &&
          /swiftshader|llvmpipe|software/i.test(
            gl.getParameter(ext.UNMASKED_RENDERER_WEBGL),
          );
        gl?.getExtension("WEBGL_lose_context")?.loseContext();
        if (!gl || software) throw Error("No hardware WebGL2");
      }
      let files = {
        wasmLoaderPath: base + "wasm/vision_wasm_internal.js",
        wasmBinaryPath: base + "wasm/vision_wasm_internal.wasm",
      };
      // Vite serves module workers in development and bundles classic workers for production.
      if (import.meta.env.DEV) {
        const factory =
          await import("@mediapipe/tasks-vision/vision_wasm_module_internal.js");
        self.ModuleFactory = factory.default;
        files = {
          wasmLoaderPath: "",
          wasmBinaryPath: (
            await import("@mediapipe/tasks-vision/vision_wasm_module_internal.wasm?url")
          ).default,
        };
      }
      tracker = await HandLandmarker.createFromOptions(files, {
        runningMode: "VIDEO",
        numHands: 2,
        minHandDetectionConfidence: 0.34,
        minHandPresenceConfidence: 0.4,
        minTrackingConfidence: 0.45,
        baseOptions: { delegate, modelAssetPath: base + "models/hand.task" },
      });
      postMessage({ ready: true });
      return;
    }
    const { frame, t } = data,
      start = performance.now();
    const { landmarks, handedness } = tracker.detectForVideo(prepare(frame), t);
    postMessage(
      { frame, t, landmarks, handedness, ms: performance.now() - start },
      [frame],
    );
  } catch (e) {
    data.frame?.close();
    postMessage({ error: String(e) });
  }
};
