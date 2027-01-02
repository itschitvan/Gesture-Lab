import { openCamera, cameraMessage } from "../../packages/camera/index.ts";
import { engine } from "./engine.ts";
import { LiveLens } from "./tracking.ts";
export class Camera {
  video = document.createElement("video");
  control = new AbortController();
  hands = new LiveLens();
  inference: number | null = null;
  paused = false;
  ready = false;
  backend = "";
  image: ImageBitmap | null = null;
  captured = -Infinity;
  received = -Infinity;
  fps = 0;
  skipped = 0;
  private revision = 0;
  reset() {
    this.revision++;
    this.hands = new LiveLens();
  }
  // Age in the displayed image, with bounded extra time if the stream stalls.
  sampleTime(now: number) {
    const grace = Math.min(220, Math.max(90, (this.inference ?? 0) * 1.7 + 32));
    if (this.hands.fading)
      return this.captured + Math.max(0, now - this.received);
    return this.captured + Math.max(0, now - this.received - grace);
  }
  async start(
    fail: (reason: string) => void,
    progress: (text: string) => void,
  ) {
    const { signal } = this.control;
    const video = this.video;
    try {
      await openCamera(video, signal, () =>
        fail("Camera disconnected. Reconnect and try again."),
      );
    } catch (e) {
      if (!signal.aborted) fail(cameraMessage(e));
      return;
    }
    if (signal.aborted) return;
    progress("Loading the hand tracker…");
    try {
      const runner = await engine(signal);
      if (signal.aborted) return;
      this.backend = runner.backend;
      this.ready = true;
      let newer = false,
        busy = false,
        last = -1,
        frameId = 0,
        tick = performance.now(),
        count = 0;
      const native = typeof video.requestVideoFrameCallback === "function";
      const queue = () => {
        if (!signal.aborted)
          frameId = native
            ? video.requestVideoFrameCallback(onFrame)
            : requestAnimationFrame(onFrame);
      };
      const onFrame = (_: number, meta?: VideoFrameCallbackMetadata) => {
        queue();
        if (
          signal.aborted ||
          this.paused ||
          video.readyState < 2 ||
          !video.videoWidth
        )
          return;
        const media = meta?.mediaTime ?? video.currentTime;
        if (media === last) return;
        last = media;
        // Remember only availability. There is no queue of old frames.
        if (busy) {
          if (newer) this.skipped++;
          newer = true;
          return;
        }
        busy = true;
        void processFrame(performance.now(), this.revision);
      };
      const processFrame = async (time: number, revision: number) => {
        let bitmap: ImageBitmap | undefined;
        try {
          // Transfer exactly one bitmap and use the returned pixels for presentation.
          const factor = Math.min(
            1,
            960 / Math.max(video.videoWidth, video.videoHeight),
          );
          bitmap = await createImageBitmap(
            video,
            factor < 1
              ? {
                  resizeWidth: Math.round(video.videoWidth * factor),
                  resizeHeight: Math.round(video.videoHeight * factor),
                  resizeQuality: "low",
                }
              : undefined,
          );
          if (signal.aborted || this.paused || revision !== this.revision)
            return;
          const reply = await runner.detect(bitmap, time);
          bitmap = reply.image;
          if (signal.aborted || this.paused || revision !== this.revision)
            return;
          this.hands.feed(reply.detections, time, bitmap.width / bitmap.height);
          this.inference = reply.ms;
          this.captured = time;
          this.received = performance.now();
          this.image?.close();
          this.image = bitmap;
          bitmap = undefined;
          count++;
          if (this.received - tick >= 1000) {
            this.fps = (count * 1000) / (this.received - tick);
            tick = this.received;
            count = 0;
          }
        } catch (e) {
          if (!signal.aborted) {
            console.error(e);
            fail("Tracking stopped. Restart the camera or try the demo.");
          }
        } finally {
          bitmap?.close();
          busy = false;
          if (
            newer &&
            !signal.aborted &&
            !this.paused &&
            video.readyState >= 2
          ) {
            busy = true;
            newer = false;
            void processFrame(performance.now(), this.revision);
          } else newer = false;
        }
      };
      const watch = setInterval(() => {
        if (this.paused) tick = performance.now();
        else if (performance.now() - Math.max(this.received, tick) > 5000)
          fail("No new camera frames. Restart the camera.");
      }, 1000);
      signal.addEventListener(
        "abort",
        () => {
          clearInterval(watch);
          if (native) video.cancelVideoFrameCallback(frameId);
          else cancelAnimationFrame(frameId);
        },
        { once: true },
      );
      queue();
    } catch (e) {
      if (!signal.aborted) {
        console.error(e);
        fail("Hand tracker unavailable. Reload or use the demo.");
      }
    }
  }
  stop() {
    this.control.abort();
    this.video.remove();
    this.image?.close();
    this.image = null;
    this.ready = false;
  }
}
