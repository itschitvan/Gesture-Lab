import "../../packages/ui/base.css";
import { cameraMessage, openCamera } from "../../packages/camera/index.ts";
import { project } from "../../packages/gestures/index.ts";
import {
  loadTracker,
  scheduleFrames,
  type Target,
  type Tracker,
} from "../../packages/vision/index.ts";
const video = document.querySelector("video")!;
const canvas = document.querySelector("canvas")!;
const ctx = canvas.getContext("2d")!;
const select = document.querySelector("select")!;
const button = document.querySelector("button")!;
const status = document.querySelector<HTMLElement>("#status")!;
const idle = document.querySelector<HTMLElement>("#idle")!;
const data = document.querySelector("output")!;
let active: AbortController | undefined;
let tracker: Tracker | undefined;
function say(text: string) {
  if (status.textContent !== text) status.textContent = text;
}
function stop(message = "Camera stopped.") {
  active?.abort();
  active = undefined;
  tracker?.close();
  tracker = undefined;
  select.disabled = false;
  button.textContent = "Start camera";
  data.value = "";
  idle.hidden = false;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  say(message);
}
async function start() {
  const control = new AbortController();
  active = control;
  const { signal } = control;
  const target = select.value as Target;
  select.disabled = true;
  button.textContent = "Stop camera";
  say("Waiting for camera permission…");
  let loading = false;
  try {
    await openCamera(video, signal, () => stop("Camera disconnected."));
    if (signal.aborted) return;
    idle.hidden = true;
    loading = true;
    say("Loading the " + target + " model…");
    const model = await loadTracker(target);
    if (signal.aborted) {
      model.close();
      return;
    }
    tracker = model;
    let lastUpdate = -Infinity;
    say("Looking for a " + target + "…");
    scheduleFrames(video, signal, (time) => {
      try {
        const result = model.read(video, time);
        const width = canvas.clientWidth,
          height = canvas.clientHeight;
        if (!width || !height) return;
        const scale = Math.min(window.devicePixelRatio, 2);
        const w = Math.round(width * scale),
          h = Math.round(height * scale);
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
        }
        ctx.setTransform(scale, 0, 0, scale, 0, 0);
        ctx.clearRect(0, 0, width, height);
        ctx.fillStyle = "#97ffe0";
        const source = { width: video.videoWidth, height: video.videoHeight };
        for (const point of result.points) {
          const { x, y } = project(point, source, { width, height });
          ctx.beginPath();
          ctx.arc(x, y, target === "hand" ? 4 : 1.6, 0, Math.PI * 2);
          ctx.fill();
        }
        say(
          result.points.length
            ? "Tracking one " + target + "."
            : "Show one " + target + " in the frame.",
        );
        if (time - lastUpdate >= 350) {
          lastUpdate = time;
          data.value =
            result.points.length +
            " points · " +
            result.inferenceMs.toFixed(1) +
            " ms inference";
        }
      } catch (error) {
        console.error(error);
        stop("Tracking interrupted. Try restarting in Chrome.");
      }
    });
  } catch (error) {
    if (signal.aborted) return;
    console.error(error);
    stop(
      loading
        ? "Model unavailable. Check the local assets and WebAssembly support, then retry."
        : cameraMessage(error),
    );
  }
}
button.addEventListener("click", () => (active ? stop() : void start()));
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && active) stop();
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden && active) stop();
});
window.addEventListener("pagehide", () => stop());
if (import.meta.hot) import.meta.hot.dispose(() => stop());
