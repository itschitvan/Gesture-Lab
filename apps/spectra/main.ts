import "./style.css";
import { cameraMessage, openCamera } from "../../packages/camera/index.ts";
import {
  project,
  type Point,
  type Size,
} from "../../packages/gestures/index.ts";
import { scheduleFrames } from "../../packages/vision/frames.ts";
import {
  clamp,
  demoRect,
  facePose,
  handWindow,
  interpolatePose,
  interpolateRect,
  opacityAt,
  twoHandWindow,
  type FacePose,
  type Rect,
} from "./geometry.ts";
import { demoAnatomy, drawDemo, handBones, skull } from "./anatomy.ts";
import type { FaceLandmarker, HandLandmarker } from "@mediapipe/tasks-vision";

const $ = <T extends HTMLElement>(id: string) =>
  document.getElementById(id) as T;
const stage = $<HTMLDivElement>("viewport"),
  canvas = $<HTMLCanvasElement>("scan");
const video = stage.querySelector("video")!;
const ctx = canvas.getContext("2d")!;
const controls = $<HTMLOutputElement>("diag");
const camera = $<HTMLButtonElement>("camera"),
  demo = $<HTMLButtonElement>("demo"),
  pause = $<HTMLButtonElement>("pause");
const status = $<HTMLSpanElement>("status"),
  hint = $<HTMLDivElement>("hint"),
  mode = $<HTMLSpanElement>("mode");
const slider = $<HTMLInputElement>("size"),
  split = $<HTMLInputElement>("split"),
  pointerMode = $<HTMLInputElement>("pointer");
const experience = document.querySelector<HTMLElement>(".experience")!;
type Mode = "demo" | "loading" | "live";
let state: Mode = "demo",
  active: AbortController | undefined;
let detectors: { hand: HandLandmarker; face: FaceLandmarker } | undefined;
let paused = false,
  nextModel: "face" | "hand" = "face",
  faceSeen = -Infinity,
  handSeen = -Infinity,
  lensSeen = -Infinity;
let face: FacePose | null = null,
  palms: Point[][] = [],
  lenses: Rect[] = [];
let gesture: [boolean, boolean] = [false, false];
let view: Size = { width: 640, height: 440 },
  source: Size = { width: 960, height: 540 };
let cursor: Point = { x: 300, y: 200 },
  cursor2: Point = { x: 100, y: 250 };
let secondFocus = false,
  handMs = 0,
  faceMs = 0,
  frames = 0,
  lastRate = performance.now(),
  fps = 0;
let detectionCount = { hand: 0, face: 0 },
  drawRequest = 0,
  disposed = false;

function say(s: string) {
  if (status.textContent !== s) status.textContent = s;
}
function clearTracking() {
  face = null;
  palms = [];
  lenses = [];
  gesture = [false, false];
  nextModel = "face";
  faceSeen = handSeen = lensSeen = -Infinity;
}
function closeDetectors() {
  detectors?.hand.close();
  detectors?.face.close();
  detectors = undefined;
}
function stop(message = "Camera stopped · demo ready") {
  active?.abort();
  active = undefined;
  closeDetectors();
  clearTracking();
  state = "demo";
  paused = false;
  video.hidden = true;
  video.pause();
  mode.textContent = "DEMO / SYNTHETIC";
  camera.textContent = "Start camera";
  demo.setAttribute("aria-pressed", "true");
  pause.textContent = "Pause";
  pause.disabled = false;
  hint.textContent = "Drag the window to explore";
  say(message);
}
function resize() {
  const old = view;
  const w = stage.clientWidth,
    h = stage.clientHeight;
  if (w < 1 || h < 1) return;
  view = { width: w, height: h };
  const d = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(w * d);
  canvas.height = Math.round(h * d);
  ctx.setTransform(d, 0, 0, d, 0, 0);
  cursor = {
    x: clamp((cursor.x / old.width) * w, 0, w),
    y: clamp((cursor.y / old.height) * h, 0, h),
  };
  cursor2 = {
    x: clamp((cursor2.x / old.width) * w, 0, w),
    y: clamp((cursor2.y / old.height) * h, 0, h),
  };
  clearTracking();
}
const observer = new ResizeObserver(resize);
observer.observe(stage);
resize();

async function start() {
  if (active) {
    stop();
    return;
  }
  clearTracking();
  const controller = new AbortController();
  active = controller;
  const { signal } = controller;
  state = "loading";
  paused = false;
  camera.textContent = "Cancel camera";
  demo.setAttribute("aria-pressed", "false");
  pause.disabled = true;
  mode.textContent = "LIVE / LOADING";
  say("Waiting for camera permission…");
  hint.textContent = "Allow camera access to continue";
  let loadedHand: HandLandmarker | undefined,
    loadedFace: FaceLandmarker | undefined,
    owned = false,
    loading = false;
  try {
    await openCamera(video, signal, () =>
      stop("Camera disconnected · demo ready"),
    );
    if (signal.aborted) return;
    video.hidden = false;
    loading = true;
    say("Loading local hand and face models…");
    const { FilesetResolver, HandLandmarker, FaceLandmarker } =
      await import("@mediapipe/tasks-vision");
    const base = import.meta.env.BASE_URL,
      vision = await FilesetResolver.forVisionTasks(base + "wasm");
    if (signal.aborted) return;
    loadedHand = await HandLandmarker.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath: base + "models/hand.task",
        delegate: "CPU",
      },
      runningMode: "VIDEO",
      numHands: 2,
      minHandDetectionConfidence: 0.5,
      minTrackingConfidence: 0.5,
    });
    if (signal.aborted) return;
    loadedFace = await FaceLandmarker.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath: base + "models/face.task",
        delegate: "CPU",
      },
      runningMode: "VIDEO",
      numFaces: 1,
      minFaceDetectionConfidence: 0.5,
      minTrackingConfidence: 0.5,
    });
    if (signal.aborted) return;
    detectors = { hand: loadedHand, face: loadedFace };
    owned = true;
    state = "live";
    camera.textContent = "Stop camera";
    pause.disabled = false;
    mode.textContent = "LIVE / ON-DEVICE";
    hint.textContent = "Pinch both hands to draw an aperture";
    say("Live · show your face and pinch with both hands");
    scheduleFrames(
      video,
      signal,
      (time) => {
        if (paused || state !== "live" || !detectors) return;
        try {
          source = { width: video.videoWidth, height: video.videoHeight };
          if (!source.width || !source.height) return;
          const before = performance.now();
          if (nextModel === "face") {
            const r = detectors.face.detectForVideo(video, time);
            nextModel = "hand";
            faceMs = performance.now() - before;
            detectionCount.face++;
            const raw = r.faceLandmarks[0]?.map((p) =>
              project(p, source, view),
            );
            const pose = raw ? facePose(raw) : null;
            if (pose) {
              face =
                face && time - faceSeen < 220
                  ? interpolatePose(face, pose, 0.62)
                  : pose;
              faceSeen = time;
            }
          } else {
            const r = detectors.hand.detectForVideo(video, time);
            nextModel = "face";
            handMs = performance.now() - before;
            detectionCount.hand++;
            const tracked = r.landmarks
              .map((points) => points.map((p) => project(p, source, view)))
              .sort((a, b) => (a[0]?.x ?? 0) - (b[0]?.x ?? 0));
            if (tracked.length) {
              if (time - handSeen > 250 || tracked.length !== palms.length)
                palms = tracked;
              else
                palms = tracked.map((points, i) =>
                  points.map((p, j) => {
                    const last = palms[i]?.[j];
                    return last
                      ? {
                          x: last.x + (p.x - last.x) * 0.67,
                          y: last.y + (p.y - last.y) * 0.67,
                        }
                      : p;
                  }),
                );
              handSeen = time;
              // Two pinches with hysteresis establish opposite corners.
              const pinch = palms.map((p, i) => {
                const a = p[4]!,
                  b = p[8]!,
                  c = p[5]!,
                  d = p[17]!;
                const ratio =
                  Math.hypot(a.x - b.x, a.y - b.y) /
                  Math.max(5, Math.hypot(c.x - d.x, c.y - d.y));
                return ratio < (gesture[i] ? 0.9 : 0.68);
              });
              gesture = [pinch[0] ?? false, pinch[1] ?? false];
              const chosen = palms.filter((_, i) => gesture[i]);
              let target: Rect[] = [];
              if (chosen.length === 2 && !split.checked) {
                const r = twoHandWindow(chosen, view);
                if (r) target = [r];
              } else
                target = chosen
                  .map((p) => handWindow(p, view))
                  .filter((r): r is Rect => !!r);
              if (target.length) {
                lenses =
                  target.length === lenses.length && time - lensSeen < 230
                    ? target.map((r, i) => interpolateRect(lenses[i]!, r, 0.52))
                    : target;
                lensSeen = time;
              }
            } else gesture = [false, false];
          }
        } catch (e) {
          console.error(e);
          stop("Tracking interrupted · restart camera or use demo");
        }
      },
      24,
    );
  } catch (e) {
    if (!signal.aborted) {
      console.error(e);
      stop(
        loading
          ? "Model unavailable · check local assets and WebAssembly, or use demo."
          : cameraMessage(e),
      );
    }
  } finally {
    if (!owned) {
      loadedHand?.close();
      loadedFace?.close();
    }
  }
}

function drawBrackets(r: Rect, a: number, label: string) {
  ctx.save();
  ctx.globalAlpha = a;
  ctx.strokeStyle = "#bfc7ff";
  ctx.lineWidth = 1;
  ctx.strokeRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1);
  ctx.lineWidth = 2;
  const l = Math.min(17, r.w * 0.17, r.h * 0.2);
  for (const [x, y, sx, sy] of [
    [r.x, r.y, 1, 1],
    [r.x + r.w, r.y, -1, 1],
    [r.x, r.y + r.h, 1, -1],
    [r.x + r.w, r.y + r.h, -1, -1],
  ] as const) {
    ctx.beginPath();
    ctx.moveTo(x + sx * l, y);
    ctx.lineTo(x, y);
    ctx.lineTo(x, y + sy * l);
    ctx.stroke();
  }
  const ty = clamp(r.y - 8, 13, view.height - 10);
  ctx.fillStyle = "#10182bdc";
  ctx.fillRect(r.x, ty - 12, Math.min(125, r.w), 15);
  ctx.font = "10px monospace";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#e2e4ff";
  ctx.fillText(label, r.x + 5, ty - 4);
  ctx.restore();
}
function drawWindow(
  r: Rect,
  alpha: number,
  p: FacePose | null,
  hands: Point[][],
  fa: number,
  ha: number,
  time: number,
  seq: number,
) {
  if (alpha < 0.01) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  ctx.rect(r.x, r.y, r.w, r.h);
  ctx.clip();
  ctx.fillStyle = "#0b132bba";
  ctx.fillRect(r.x, r.y, r.w, r.h);
  // A subtle registration grid only inside the scan region.
  ctx.lineWidth = 0.5;
  ctx.strokeStyle = "#8ea2e222";
  for (let x = r.x + 12; x < r.x + r.w; x += 24) {
    ctx.beginPath();
    ctx.moveTo(x, r.y);
    ctx.lineTo(x, r.y + r.h);
    ctx.stroke();
  }
  for (let y = r.y + 12; y < r.y + r.h; y += 24) {
    ctx.beginPath();
    ctx.moveTo(r.x, y);
    ctx.lineTo(r.x + r.w, y);
    ctx.stroke();
  }
  if (p && fa > 0) skull(ctx, p, fa);
  hands.forEach((h) => handBones(ctx, h, ha));
  // Keep the animated scan beam within the exact rectangular aperture.
  const sweepY = r.y + r.h * ((time * 0.00026) % 1);
  const beam = ctx.createLinearGradient(0, sweepY - 10, 0, sweepY + 10);
  beam.addColorStop(0, "#a9bcff00");
  beam.addColorStop(0.5, "#b7c9ff55");
  beam.addColorStop(1, "#a9bcff00");
  ctx.fillStyle = beam;
  ctx.fillRect(r.x, sweepY - 10, r.w, 20);
  ctx.strokeStyle = "#dddfff9a";
  ctx.beginPath();
  ctx.moveTo(r.x, sweepY);
  ctx.lineTo(r.x + r.w, sweepY);
  ctx.stroke();
  ctx.restore();
  drawBrackets(r, alpha, "SCAN 0" + (seq + 1) + " / XR");
}
function draw(t: number) {
  if (disposed) return;
  drawRequest = requestAnimationFrame(draw);
  if (paused) return;
  frames++;
  if (t - lastRate >= 500) {
    fps = (frames * 1000) / (t - lastRate);
    frames = 0;
    lastRate = t;
  }
  ctx.clearRect(0, 0, view.width, view.height);
  const isDemo = state === "demo";
  let dp: FacePose | null = face,
    dh = palms,
    fa = opacityAt(faceSeen, t, 170, 260),
    ha = opacityAt(handSeen, t, 170, 260);
  if (isDemo || state === "loading") {
    const data = demoAnatomy(view);
    dp = data.face;
    dh = data.hands;
    fa = ha = 1;
    drawDemo(ctx, view, dp, dh);
  }
  let drawRects: Rect[] = [],
    opacity = 1;
  const w = Number(slider.value);
  if (isDemo || pointerMode.checked) {
    drawRects = [demoRect(cursor, view, w)];
    if (split.checked) drawRects.push(demoRect(cursor2, view, w * 0.78));
  } else if (state === "live") {
    drawRects = lenses;
    opacity = opacityAt(lensSeen, t, 150, 240);
  }
  drawRects.forEach((r, i) => drawWindow(r, opacity, dp, dh, fa, ha, t, i));
  if (!controls.hidden) {
    if (state === "live" && ha > 0.015) {
      ctx.save();
      ctx.globalAlpha = ha;
      ctx.fillStyle = "#dcdeff";
      ctx.strokeStyle = "#b9c5f9";
      palms.forEach((h) =>
        [4, 8].forEach((i) => {
          const p = h[i];
          if (!p) return;
          ctx.beginPath();
          ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
          ctx.fill();
        }),
      );
      ctx.restore();
    }
    controls.value =
      state.toUpperCase() +
      "\nRender " +
      fps.toFixed(0) +
      " fps\nHand " +
      handMs.toFixed(1) +
      "ms / " +
      detectionCount.hand +
      " samples\nFace " +
      faceMs.toFixed(1) +
      "ms / " +
      detectionCount.face +
      " samples\n" +
      (isDemo ? "Synthetic input" : "Live camera") +
      " · " +
      drawRects.length +
      " aperture(s)";
  }
  if (state === "live") {
    if (pointerMode.checked) {
      hint.textContent = "Pointer mode · drag to scan";
      say("Live · pointer controls, local face and hand tracking");
    } else if (opacity > 0.03) {
      hint.textContent = "Release pinch to hide the aperture";
      say(
        "Live · scanning " +
          (fa > 0.05 ? "face" : "no face") +
          " / " +
          (ha > 0.05 ? palms.length + " hand(s)" : "no hands"),
      );
    } else {
      hint.textContent = "Pinch to draw a scan aperture";
      say("Live · waiting for a pinch");
    }
  }
}
drawRequest = requestAnimationFrame(draw);
function moveCursor(x: number, y: number, second = false) {
  const p = { x: clamp(x, 0, view.width), y: clamp(y, 0, view.height) };
  if (second) cursor2 = p;
  else cursor = p;
}
canvas.addEventListener("pointerdown", (e) => {
  if (state !== "demo" && !pointerMode.checked) return;
  canvas.setPointerCapture(e.pointerId);
  secondFocus = split.checked && e.shiftKey;
  const b = canvas.getBoundingClientRect();
  if (split.checked && !e.shiftKey) {
    const d1 = Math.hypot(
      e.clientX - b.left - cursor.x,
      e.clientY - b.top - cursor.y,
    );
    const d2 = Math.hypot(
      e.clientX - b.left - cursor2.x,
      e.clientY - b.top - cursor2.y,
    );
    secondFocus = d2 < d1;
  }
  moveCursor(e.clientX - b.left, e.clientY - b.top, secondFocus);
});
canvas.addEventListener("pointermove", (e) => {
  if (!canvas.hasPointerCapture(e.pointerId)) return;
  const b = canvas.getBoundingClientRect();
  moveCursor(e.clientX - b.left, e.clientY - b.top, secondFocus);
});
canvas.addEventListener("pointerup", (e) => {
  if (canvas.hasPointerCapture(e.pointerId))
    canvas.releasePointerCapture(e.pointerId);
});
function reset() {
  slider.value = "272";
  cursor = { x: view.width * 0.57, y: view.height * 0.4 };
  cursor2 = { x: view.width * 0.27, y: view.height * 0.7 };
  clearTracking();
  if (paused) togglePause();
}
function togglePause() {
  if (state === "loading") return;
  paused = !paused;
  pause.textContent = paused ? "Resume" : "Pause";
  if (paused) {
    if (state === "live") video.pause();
    say("Paused · frames are frozen locally");
    hint.textContent = "Paused · resume when ready";
  } else {
    clearTracking();
    if (state === "live")
      void video.play().catch(() => stop("Camera interrupted"));
    else {
      hint.textContent = "Drag the window to explore";
      say("Demo ready · no camera access");
    }
  }
}
function toggleDiagnostics() {
  controls.hidden = !controls.hidden;
  $("diagnostics").setAttribute("aria-pressed", String(!controls.hidden));
}
function toggleClean(force?: boolean) {
  const value = force ?? !experience.classList.contains("clean");
  experience.classList.toggle("clean", value);
  $("clean").setAttribute("aria-pressed", String(value));
}
function key(e: KeyboardEvent) {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.target instanceof HTMLInputElement && e.key !== "Escape") return;
  const target = e.shiftKey && split.checked ? cursor2 : cursor;
  const deltas: Record<string, readonly [number, number]> = {
    ArrowLeft: [-18, 0],
    ArrowRight: [18, 0],
    ArrowUp: [0, -18],
    ArrowDown: [0, 18],
  };
  const delta = deltas[e.key];
  if (delta && (state === "demo" || pointerMode.checked)) {
    e.preventDefault();
    moveCursor(
      target.x + delta[0],
      target.y + delta[1],
      e.shiftKey && split.checked,
    );
  } else if (["+", "=", "-", "_"].includes(e.key)) {
    e.preventDefault();
    slider.value = String(
      clamp(
        Number(slider.value) + (e.key === "-" || e.key === "_" ? -22 : 22),
        120,
        440,
      ),
    );
  } else if (e.key.toLowerCase() === "r") reset();
  else if (e.key.toLowerCase() === "d") toggleDiagnostics();
  else if (e.key.toLowerCase() === "h") toggleClean();
  else if (e.key === " " && e.target === canvas) {
    e.preventDefault();
    togglePause();
  } else if (e.key === "Escape") {
    if (experience.classList.contains("clean")) toggleClean(false);
    else if (active) stop();
  }
}
camera.addEventListener("click", () => void start());
demo.addEventListener("click", () => {
  if (state === "demo") reset();
  else stop();
});
pause.addEventListener("click", togglePause);
$("reset").addEventListener("click", reset);
$("diagnostics").addEventListener("click", toggleDiagnostics);
$("clean").addEventListener("click", () => toggleClean());
$("restore").addEventListener("click", () => toggleClean(false));
$("fullscreen").addEventListener("click", () => {
  if (document.fullscreenElement)
    void document.exitFullscreen().catch(() => {});
  else
    void experience
      .requestFullscreen()
      .catch(() => say("Fullscreen unavailable in this browser."));
});
document.addEventListener("keydown", key);
document.addEventListener("visibilitychange", () => {
  if (document.hidden && active)
    stop("Camera stopped when tab hidden · demo ready");
});
function dispose() {
  stop();
  disposed = true;
  observer.disconnect();
  cancelAnimationFrame(drawRequest);
}
window.addEventListener("pagehide", dispose, { once: true });
if (import.meta.hot) import.meta.hot.dispose(dispose);
video.hidden = true;
pause.disabled = false;
reset();
