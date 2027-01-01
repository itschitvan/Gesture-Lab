import type { Point } from "../gestures/index.ts";
export { scheduleFrames } from "./frames.ts";
export type Target = "hand" | "face";
export interface Sample {
  target: Target;
  timeMs: number;
  points: readonly (Point & { z: number })[];
  inferenceMs: number;
}
export interface Tracker {
  read(video: HTMLVideoElement, timeMs: number): Sample;
  close(): void;
}

export async function loadTracker(target: Target): Promise<Tracker> {
  const { FilesetResolver, HandLandmarker, FaceLandmarker } =
    await import("@mediapipe/tasks-vision");
  const base = import.meta.env.BASE_URL;
  const files = await FilesetResolver.forVisionTasks(base + "wasm");
  const options = {
    baseOptions: {
      modelAssetPath: base + "models/" + target + ".task",
      delegate: "CPU" as const,
    },
    runningMode: "VIDEO" as const,
  };
  const detector =
    target === "hand"
      ? await HandLandmarker.createFromOptions(files, {
          ...options,
          numHands: 1,
        })
      : await FaceLandmarker.createFromOptions(files, {
          ...options,
          numFaces: 1,
        });
  return {
    read(video, timeMs) {
      const start = performance.now();
      const result = detector.detectForVideo(video, timeMs);
      const list =
        "faceLandmarks" in result ? result.faceLandmarks : result.landmarks;
      return {
        target,
        timeMs,
        points: list[0] ?? [],
        inferenceMs: performance.now() - start,
      };
    },
    close() {
      detector.close();
    },
  };
}
