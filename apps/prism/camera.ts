import { scheduleFrames } from "../../packages/vision/index.ts";
import { openCamera, cameraMessage } from "../../packages/camera/index.ts";
import { Hands } from "./tracking.ts";
export class Camera {
  video = document.createElement("video");
  control = new AbortController();
  hands = new Hands();
  inference: number | null = null;
  paused = false;
  ready = false;
  async start(
    fail: (reason: string) => void,
    progress: (text: string) => void,
  ) {
    const { signal } = this.control;
    try {
      await openCamera(this.video, signal, () =>
        fail("Camera disconnected. Reconnect and try again."),
      );
    } catch (e) {
      if (!signal.aborted) fail(cameraMessage(e));
      return;
    }
    if (signal.aborted) return;
    progress("Loading the hand tracker…");
    try {
      const { FilesetResolver, HandLandmarker } =
        await import("@mediapipe/tasks-vision");
      const base = import.meta.env.BASE_URL;
      const files = await FilesetResolver.forVisionTasks(base + "wasm");
      if (signal.aborted) return;
      const detector = await HandLandmarker.createFromOptions(files, {
        baseOptions: {
          modelAssetPath: base + "models/hand.task",
          delegate: "CPU",
        },
        numHands: 2,
        runningMode: "VIDEO",
        minHandDetectionConfidence: 0.52,
        minTrackingConfidence: 0.5,
        minHandPresenceConfidence: 0.52,
      });
      if (signal.aborted) {
        detector.close();
        return;
      }
      signal.addEventListener("abort", () => detector.close(), { once: true });
      this.ready = true;
      scheduleFrames(
        this.video,
        signal,
        (now) => {
          if (this.paused) return;
          try {
            const t = performance.now();
            const result = detector.detectForVideo(this.video, now);
            this.inference = performance.now() - t;
            this.hands.feed(
              result.landmarks.map((points, i) => {
                const c = result.handedness[i]?.[0];
                return {
                  points,
                  side: c?.categoryName ?? "",
                  score: c?.score ?? 0,
                };
              }),
              performance.now(),
              this.video.videoWidth / this.video.videoHeight,
            );
          } catch (e) {
            console.error(e);
            fail("Tracking stopped. Restart the camera or try the demo.");
          }
        },
        32,
      );
    } catch (e) {
      if (!signal.aborted) {
        console.error(e);
        fail("Hand tracker unavailable. Reload the page or use the demo.");
      }
    }
  }
  stop() {
    this.control.abort();
    this.ready = false;
  }
}
