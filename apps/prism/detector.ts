import { HandLandmarker, FilesetResolver } from "@mediapipe/tasks-vision";
import loader from "@mediapipe/tasks-vision/vision_wasm_module_internal.js?url";
import binary from "@mediapipe/tasks-vision/vision_wasm_module_internal.wasm?url";

export async function detector(base: string) {
  const files = await FilesetResolver.forVisionTasks(base + "wasm", true);
  files.wasmLoaderPath = new URL(loader, location.origin).href;
  files.wasmBinaryPath = new URL(binary, location.origin).href;
  const model = await HandLandmarker.createFromOptions(files, {
    baseOptions: { modelAssetPath: base + "models/hand.task", delegate: "CPU" },
    runningMode: "VIDEO",
    numHands: 2,
    minHandDetectionConfidence: 0.38,
    minHandPresenceConfidence: 0.4,
    minTrackingConfidence: 0.42,
  });
  return {
    close: () => model.close(),
    detect(image: ImageBitmap, time: number) {
      const start = performance.now();
      const result = model.detectForVideo(image, time);
      const detections = result.landmarks.map((points, i) => {
        const label = result.handedness[i]?.[0];
        return {
          points,
          side: label?.categoryName ?? "",
          score: label?.score ?? 0,
        };
      });
      return { detections, ms: performance.now() - start };
    },
  };
}
