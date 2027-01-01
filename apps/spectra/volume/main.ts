import "./style.css";
import { openCamera, cameraMessage } from "../../../packages/camera/index.ts";
import { scheduleFrames } from "../../../packages/vision/frames.ts";
import { project } from "../../../packages/gestures/index.ts";
import js from "@mediapipe/tasks-vision/vision_wasm_module_internal.js?url";
import wasm from "@mediapipe/tasks-vision/vision_wasm_module_internal.wasm?url";
import credits from "./credits.txt?url&no-inline";
import { createScene, headPose, demo, type Head } from "./scene.ts";
import {
  Scanner,
  hit,
  dist,
  smooth,
  adjust,
  type Palm,
  type XYZ,
} from "./scanner.ts";
import { clamp } from "../geometry.ts";
document
  .querySelectorAll<HTMLAnchorElement>(".credits")
  .forEach((a) => (a.href = credits));
const el = (id: string) => document.getElementById(id)!;
const button = (id: string) => el(id) as HTMLButtonElement;
const video = document.querySelector("video")!,
  canvas = document.querySelector("canvas")!;
const frames = el("frames"),
  dialog = document.querySelector("dialog")!,
  stats = document.querySelector("output")!;
const controls = document.querySelector("aside")!,
  body = document.body;
const windows = new Scanner();
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
let scene: Awaited<ReturnType<typeof createScene>>;
let mode: "home" | "demo" | "camera" = "home",
  paused = false,
  bones = true,
  ready = false,
  busy = false;
let controller: AbortController | undefined,
  worker: Worker | undefined,
  epoch = 0;
let w = innerWidth,
  h = innerHeight,
  clock = 0,
  prev = 0,
  frame = 0,
  framesCount = 0,
  second = 0,
  started = 0;
let lastResult = 0,
  delay = 0,
  faceMs = 0,
  handMs = 0,
  quality = 640;
let points: XYZ[] = [],
  head: Head | undefined,
  seen = -Infinity,
  since = 0,
  residual = 0,
  nextId = 0;
let palms: Palm[] = [];
type Result = {
  t: number;
  face?: XYZ[];
  matrix: number[];
  jaw: number;
  hands: XYZ[][];
  faceMs: number;
  handMs: number;
};
function resetTracks() {
  points = [];
  head = undefined;
  seen = -Infinity;
  palms = [];
  windows.closed.clear();
  windows.release();
}
function resize() {
  w = innerWidth;
  h = innerHeight;
  windows.resize(w, h);
  scene.resize(w, h, Math.min(devicePixelRatio, quality === 480 ? 1 : 1.6));
  resetTracks();
  paint();
}
function paint() {
  frames.replaceChildren();
  el("mask").replaceChildren();
  if (mode === "home") return;
  windows.rects.forEach((r, i) => {
    const rect = document.createElementNS("http://www.w3.org/2000/svg", "rect");
    for (const [key, val] of Object.entries({
      x: r.x,
      y: r.y,
      width: r.w,
      height: r.h,
    }))
      rect.setAttribute(key, String(Math.round(val)));
    el("mask").append(rect);
    const div = document.createElement("div");
    div.className =
      "frame" +
      (windows.selected === i ? " chosen" : "") +
      (windows.hover === i || windows.grip?.hit.index === i ? " hover" : "");
    Object.assign(div.style, {
      left: Math.round(r.x) + "px",
      top: Math.round(r.y) + "px",
      width: Math.round(r.w) + "px",
      height: Math.round(r.h) + "px",
    });
    if (windows.selected === i && r.w > 125)
      div.innerHTML =
        "<span>" + Math.round(r.w) + " × " + Math.round(r.h) + " px</span>";
    frames.append(div);
  });
  button("remove").disabled = !windows.rects.length;
  button("add").disabled = windows.rects.length >= 4;
}
function stop() {
  ++epoch;
  worker?.terminate();
  worker = undefined;
  controller?.abort();
  controller = undefined;
  ready = busy = false;
  resetTracks();
}
function enter(m: typeof mode) {
  mode = m;
  paused = false;
  clock = 0;
  bones = true;
  started = performance.now();
  second = started;
  framesCount = 0;
  body.className =
    m === "home" ? "" : m === "camera" ? "active live" : "active";
  controls.hidden = m === "home";
  stats.hidden = true;
  el("pause").textContent = "Pause";
  el("overlay").setAttribute("aria-pressed", "true");
  el("status").textContent =
    m === "demo" ? "DEMO · SIMULATED" : m === "camera" ? "LOADING MODELS" : "";
  el("error").textContent = "";
  el("tip").textContent = "";
  quality = 640;
  lastResult = delay = faceMs = handMs = 0;
  resize();
  windows.reset();
  paint();
  window.scrollTo(0, 0);
}
function exit(msg = "") {
  stop();
  enter("home");
  el("error").textContent = msg;
  button("start").disabled = button("demo").disabled = false;
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
}
function result(data: Result) {
  const t = performance.now(),
    dt = Math.max(1, t - lastResult);
  faceMs = data.faceMs;
  handMs = data.handMs;
  lastResult = t;
  delay = t - data.t;
  if (quality === 640 && t - started > 4500 && faceMs + handMs > 65) {
    quality = 480;
    scene.resize(w, h, 1);
  }
  const source = { width: video.videoWidth, height: video.videoHeight };
  if (!source.width || !source.height) return;
  const k = Math.max(w / source.width, h / source.height);
  const map = (p: XYZ) => ({
    ...project(p, source, { width: w, height: h }),
    z: -p.z * source.width * k,
  });
  if (data.face && data.face.length >= 468 && data.matrix?.length === 16) {
    const fresh = t - seen > 230 || !head;
    if (fresh) since = t;
    points = smooth(fresh ? [] : points, data.face.map(map), dt);
    const pose = headPose(points, data.matrix, data.jaw);
    residual = pose.residual;
    if (!fresh && head) {
      const a = 1 - Math.exp(-dt / 42);
      pose.q = head.q.slerp(pose.q, a);
      pose.scale = head.scale + (pose.scale - head.scale) * a;
      pose.jaw = head.jaw + (pose.jaw - head.jaw) * a;
    }
    head = pose;
    seen = t;
  }
  const old = palms.filter((a) => t - a.seen < 210);
  const raw = data.hands
    .filter((p) => p.length === 21)
    .map((hand) => hand.map(map));
  const pairs = raw
    .flatMap((p, i) => old.map((a) => ({ a, i, d: dist(a.p[0]!, p[0]!) })))
    .sort((a, b) => a.d - b.d);
  const match = new Map<number, Palm>(),
    used = new Set<number>();
  for (const { a, i, d } of pairs) {
    if (
      match.has(i) ||
      used.has(a.id) ||
      d > Math.max(80, dist(a.p[0]!, a.p[9]!) * 0.9)
    )
      continue;
    match.set(i, a);
    used.add(a.id);
  }
  const current = raw.map((p, i) => {
    const a = match.get(i);
    return {
      p: smooth(a?.p ?? [], p, dt),
      id: a?.id ?? nextId++,
      seen: t,
      born: a?.born ?? t,
    };
  });
  palms = current.concat(old.filter((a) => !used.has(a.id))).slice(0, 2);
  const before = windows.hover,
    was = windows.grip;
  windows.track(current);
  if (before !== windows.hover || was || windows.grip) paint();
}
async function start() {
  if (!scene.accelerated) {
    el("error").textContent =
      "Live tracking needs WebGL 2. Enable graphics acceleration or try the demo.";
    return;
  }
  const id = ++epoch;
  button("start").disabled = button("demo").disabled = true;
  el("error").textContent = "";
  el("status").textContent = "ALLOW CAMERA";
  try {
    if (
      !navigator.mediaDevices?.getUserMedia ||
      !window.Worker ||
      !window.createImageBitmap ||
      !window.OffscreenCanvas
    )
      throw Error("Use a modern browser over HTTPS or localhost.");
    controller = new AbortController();
    await openCamera(video, controller.signal, () => {
      if (id === epoch) exit("Camera disconnected.");
    });
    if (epoch !== id) return;
    enter("camera");
    worker = new Worker(new URL("./vision.worker.ts", import.meta.url), {
      type: "module",
    });
    function failure(e: unknown) {
      if (id !== epoch) return;
      console.error(e);
      exit(
        "Tracking could not start. Reload in Chrome or Edge, or try the demo.",
      );
    }
    worker.onerror = (e) => failure(e.message);
    worker.onmessage = ({ data }) => {
      if (id !== epoch) return;
      if (data.error) return failure(data.error);
      if (data.ready) {
        ready = true;
        el("status").textContent = "LIVE · SIMULATED";
        return;
      }
      busy = false;
      if (!paused && performance.now() - data.t < 350) result(data);
    };
    const url = (path: string) => new URL(path, document.baseURI).href;
    worker.postMessage({
      base: url(import.meta.env.BASE_URL),
      js: url(js),
      wasm: url(wasm),
    });
    scheduleFrames(
      video,
      controller.signal,
      (t) => {
        if (!paused) void capture(t);
      },
      32,
    );
    setTimeout(() => {
      if (epoch === id && !ready) failure("Model timeout");
    }, 45000);
  } catch (e) {
    if (id === epoch)
      exit(e instanceof DOMException ? cameraMessage(e) : String(e));
  }
}
async function capture(t: number) {
  if (busy || !worker || !ready || video.readyState < 2) return;
  const id = epoch;
  busy = true;
  try {
    const k = Math.min(
      1,
      quality / Math.max(video.videoWidth, video.videoHeight),
    );
    const bitmap = await createImageBitmap(video, {
      resizeWidth: Math.round(video.videoWidth * k),
      resizeHeight: Math.round(video.videoHeight * k),
      resizeQuality: "low",
    });
    if (id !== epoch || paused) {
      bitmap.close();
      if (id === epoch) busy = false;
      return;
    }
    worker.postMessage({ bitmap, t }, [bitmap]);
  } catch {
    if (id === epoch)
      exit("Could not read the camera frame. Try restarting the camera.");
  }
}
const fade = (t: number, start: number, end: number) =>
  clamp(Math.min((t - start) / 110, (240 - t + end) / 130), 0, 1);
function draw(t: number) {
  frame = requestAnimationFrame(draw);
  if (!scene.accelerated && t - prev < 45) return;
  if (!paused) clock += Math.min(0.1, (t - prev) / 1000);
  prev = t;
  if (mode === "home") {
    const a = reduced ? 0 : clock;
    const { head } = demo(w, h, a, true);
    el("plate").style.setProperty("--line", 50 + 45 * Math.sin(a * 0.82) + "%");
    scene.render(head, 1.24, []);
    return;
  }
  let tip = "";
  if (mode === "demo") {
    const { head, p } = demo(w, h, clock, false);
    scene.render(head, bones ? 1.22 : 0, bones ? [{ p, alpha: 1 }] : []);
  } else {
    const now = paused ? lastResult : t;
    if (windows.grip && windows.grip.owner >= 0 && now - lastResult > 240) {
      windows.release();
      paint();
    }
    scene.render(
      head,
      bones ? fade(now, since, seen) * 1.16 : 0,
      bones
        ? palms.map((a) => ({ p: a.p, alpha: fade(now, a.born, a.seen) }))
        : [],
    );
    if (!ready) tip = "Loading face and hand tracking…";
    else if (now - seen > 480 && !palms.some((p) => now - p.seen < 480))
      tip = "Move your face or hand into view";
  }
  if (!windows.rects.length) tip = "Press + to add a scan window";
  if (!tip && t - started < 7000)
    tip =
      mode === "camera"
        ? "Pinch an edge to move or a corner to resize"
        : "Drag the window to move it or a corner to resize";
  if (paused) tip = "Paused";
  if (el("tip").textContent !== tip) el("tip").textContent = tip;
  framesCount++;
  if (t - second > 1000) {
    const fps = Math.round((framesCount * 1000) / (t - second));
    second = t;
    framesCount = 0;
    stats.textContent =
      "Render  " +
      fps +
      " fps" +
      (mode === "demo"
        ? "\nSynthetic motion"
        : lastResult
          ? "\nFace    " +
            faceMs.toFixed(1) +
            " ms\nHands   " +
            handMs.toFixed(1) +
            " ms\nDelay   " +
            delay.toFixed(1) +
            " ms\nChin Δ  " +
            (t - seen < 240 ? residual.toFixed(1) + " px" : "—") +
            "\nCamera  " +
            video.videoWidth +
            " × " +
            video.videoHeight
          : "\nWaiting for tracker");
  }
}
frames.onpointerdown = (e) => {
  if (!e.isPrimary || e.button !== 0) return;
  if (windows.begin(-1, { x: e.clientX, y: e.clientY })) {
    frames.setPointerCapture(e.pointerId);
    paint();
  }
};
frames.onpointermove = (e) => {
  if (!e.isPrimary) return;
  const p = { x: e.clientX, y: e.clientY },
    g = windows.grip?.hit ?? hit(windows.rects, p);
  frames.style.cursor = g
    ? g.x
      ? g.x === g.y
        ? "nwse-resize"
        : "nesw-resize"
      : "move"
    : "crosshair";
  if (windows.grip?.owner === -1) {
    windows.move(p);
    paint();
  }
};
frames.onlostpointercapture = () => {
  if (windows.grip?.owner === -1) {
    windows.release();
    paint();
  }
};
button("start").onclick = start;
button("demo").onclick = () => enter("demo");
button("exit").onclick = () => exit();
button("pause").onclick = () => {
  paused = !paused;
  windows.release();
  paint();
  if (mode === "camera") {
    if (paused) video.pause();
    else {
      resetTracks();
      video.play().catch(() => exit("Camera playback interrupted."));
    }
  }
  el("pause").textContent = paused ? "Resume" : "Pause";
};
button("reset").onclick = () => {
  windows.reset();
  paint();
};
button("add").onclick = () => {
  windows.add();
  paint();
};
button("remove").onclick = () => {
  windows.remove();
  paint();
};
button("overlay").onclick = () => {
  bones = !bones;
  el("overlay").setAttribute("aria-pressed", String(bones));
};
button("full").disabled = !document.fullscreenEnabled;
button("full").onclick = () => {
  void (
    document.fullscreenElement
      ? document.exitFullscreen()
      : document.documentElement.requestFullscreen()
  ).catch(() => {
    el("status").textContent = "FULLSCREEN BLOCKED";
  });
};
button("help").onclick = () => dialog.showModal();
button("close").onclick = () => dialog.close();
document.onkeydown = (e) => {
  if (
    dialog.open ||
    e.ctrlKey ||
    e.metaKey ||
    e.altKey ||
    (e.repeat && !e.key.startsWith("Arrow"))
  )
    return;
  if (e.key === "Escape") {
    if (windows.grip) {
      windows.release(true);
      paint();
      return;
    }
    if (controller || mode !== "home") exit();
    return;
  }
  if (mode === "home") return;
  const key = e.key.toLowerCase();
  const action: Record<string, string> = {
    " ": "pause",
    r: "reset",
    f: "full",
    n: "add",
    delete: "remove",
  };
  if (action[key]) {
    e.preventDefault();
    button(action[key]).click();
  }
  if (key === "h") body.classList.toggle("quiet");
  if (key === "d") stats.hidden = !stats.hidden;
  const i = windows.selected,
    r = windows.rects[i];
  if (r && key.startsWith("arrow")) {
    e.preventDefault();
    const s = e.shiftKey ? 1 : 0;
    windows.rects[i] = adjust(
      r,
      { index: i, x: s, y: s },
      key === "arrowleft" ? -8 : key === "arrowright" ? 8 : 0,
      key === "arrowup" ? -8 : key === "arrowdown" ? 8 : 0,
      w,
      h,
    );
    paint();
  }
};
async function init() {
  try {
    scene = await createScene(canvas);
    enter("home");
    button("demo").disabled = button("start").disabled = false;
    addEventListener("resize", resize);
    frame = requestAnimationFrame(draw);
  } catch (e) {
    console.error(e);
    el("error").textContent =
      "Could not load the skull. Check your connection and reload.";
  }
}
function dispose() {
  stop();
  cancelAnimationFrame(frame);
  scene?.dispose();
  removeEventListener("resize", resize);
}
addEventListener("pagehide", dispose);
addEventListener("pageshow", (e) => {
  if (e.persisted) location.reload();
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden && controller)
    exit("Camera stopped when the tab was hidden.");
});
if (import.meta.hot) import.meta.hot.dispose(dispose);
void init();
