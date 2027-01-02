import { focusPoint } from "./search.ts";
import "./style.css";
import { openCamera, cameraMessage } from "../../../packages/camera/index.ts";
import { scheduleFrames } from "../../../packages/vision/frames.ts";
import {
  Pipeline,
  Scheduler,
  hardwareDelegate,
  type Result,
} from "./pipeline.ts";
import { Registration } from "./tracking.ts";
import { debugCanvas, debugText } from "./diagnostics.ts";
import credits from "./credits.txt?url&no-inline";
import { createScene, demo } from "./scene.ts";
import { Scanner, hit, adjust, limit, minStrip } from "./scanner.ts";
import template from "./view.html?raw";
import mark from "./mark.svg?url";
document.body.innerHTML = template;
(document.getElementById("mark") as HTMLImageElement).src = mark;
(document.getElementById("classic") as HTMLAnchorElement).href =
  import.meta.env.BASE_URL + "spectra/?classic=1";
document.querySelector<HTMLLinkElement>('link[rel="icon"]')!.href = mark;
document
  .querySelectorAll<HTMLAnchorElement>(".credits")
  .forEach((a) => (a.href = credits));
const el = (id: string) => document.getElementById(id)!;
const button = (id: string) => el(id) as HTMLButtonElement;
const video = document.querySelector("video")!,
  canvas = el("skeleton") as HTMLCanvasElement;
const feed = el("feed") as HTMLCanvasElement,
  debug = el("debug") as HTMLCanvasElement;
const sample = document.createElement("canvas"),
  snapshot = sample.getContext("2d", { alpha: false })!,
  present = feed.getContext("2d", { alpha: false })!;
const cursor = el("cursor");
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
  worker: Pipeline | undefined,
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
  processed = 0,
  version = 0;
let scheduler = new Scheduler(),
  tracking = new Registration();
let cameraDraws = 0,
  queued = false;
// #sample may already be in flight at pause. Only the committed
// observation belongs to the pixels in #feed.
let committed: Result | undefined;
let lastProbe = -Infinity;
let visible = false;
const probe = document.createElement("canvas");
const pixels = probe.getContext("2d", { willReadFrequently: true })!;
function measureLayer() {
  // Read before the WebGL back buffer is discarded. No camera, tint,
  // brackets or controls contribute alpha to this small diagnostic sample.
  const k = Math.min(1, 240 / Math.max(w, h));
  probe.width = Math.max(1, Math.round(w * k));
  probe.height = Math.max(1, Math.round(h * k));
  pixels.drawImage(canvas, 0, 0, probe.width, probe.height);
  const data = pixels.getImageData(0, 0, probe.width, probe.height).data;
  let count = 0;
  for (let i = 3; i < data.length; i += 4)
    if (data[i]! > 24 && ++count >= 3) return true;
  return false;
}
function resetTracks() {
  committed = undefined;
  visible = false;
  lastProbe = -Infinity;
  version++;
  tracking = new Registration();
  windows.resetTracking();
  cursor.hidden = true;
  debug.getContext("2d")!.clearRect(0, 0, w, h);
  if (mode === "camera") {
    el("scan").hidden = true;
    feed.hidden = true;
    video.hidden = false;
  }
}
function renderLive(force = false) {
  const palms = tracking.hands.tracks.filter((a) => a.seen === tracking.time);
  const skull = tracking.rawFace.length ? tracking.head : undefined;
  const draw = !!(
    committed &&
    bones &&
    windows.rects.length &&
    (skull || palms.length)
  );
  el("scan").hidden = !draw;
  if (draw) {
    scene.render(
      skull,
      1.32,
      palms.map((a) => ({ p: a.p, alpha: 1.12 })),
      windows.rects,
    );
    cameraDraws++;
    const now = performance.now();
    if (force || now - lastProbe > 300) {
      visible = measureLayer();
      lastProbe = now;
    }
  } else {
    visible = false;
    lastProbe = -Infinity;
  }
  const state = worker?.recovered ? "CPU RECOVERY" : "LIVE";
  el("status").textContent = [
    state,
    skull ? "FACE" : "",
    palms.length ? palms.length + " HAND" + (palms.length > 1 ? "S" : "") : "",
    visible ? "BONES" : "",
    "SIMULATED",
  ]
    .filter(Boolean)
    .join(" · ");
  if (!stats.hidden) debugCanvas(debug, tracking);
}
function liveTip() {
  const hands = tracking.hands.tracks.some((a) => a.seen === tracking.time);
  const face = tracking.rawFace.length > 0;
  if (!bones) return "Bones are off · Select Bones to show the scan";
  if (!face && !hands)
    return "No face or hand found · Move closer and check lighting";
  if (!windows.rects.length)
    return "Open your hand, pinch, draw and release · Or drag with the mouse";
  if (!visible)
    return (
      (face && hands ? "Face and hands" : face ? "Face only" : "Hands only") +
      " tracked · No bones here. Move the window over the target"
    );
  return "";
}
function resize() {
  w = innerWidth;
  h = innerHeight;
  windows.resize(w, h);
  debug.width = w;
  debug.height = h;
  scene.resize(
    w,
    h,
    Math.min(devicePixelRatio, scheduler.resolution <= 640 ? 1 : 1.5),
  );
  const saved = committed;
  resetTracks();
  paint(false);
  if (mode === "camera" && saved) {
    committed = saved;
    tracking.update(saved, feed, { width: w, height: h });
    feed.hidden = false;
    renderLive(true);
  }
}
let prevLayout = "";
function paint(redraw = true) {
  const layout = JSON.stringify([
    mode,
    windows.rects,
    windows.selected,
    windows.hover,
    windows.grip?.hit.index,
  ]);
  if (layout === prevLayout) return;
  prevLayout = layout;
  frames.replaceChildren();
  el("mask").replaceChildren();
  if (mode === "home") return;
  windows.rects.forEach((r, i) => {
    if (mode === "demo") {
      const rect = document.createElementNS(
        "http://www.w3.org/2000/svg",
        "rect",
      );
      for (const [key, val] of Object.entries({
        x: r.x,
        y: r.y,
        width: r.w,
        height: r.h,
      }))
        rect.setAttribute(key, String(Math.round(val)));
      el("mask").append(rect);
    }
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
    if (windows.selected === i && r.w > 125 && r.h > 52)
      div.innerHTML =
        "<span>" + Math.round(r.w) + " × " + Math.round(r.h) + " px</span>";
    frames.append(div);
  });
  button("remove").disabled = !windows.rects.length;
  button("clear").disabled = !windows.rects.length;
  for (const id of ["add", "row", "column"])
    button(id).disabled = windows.rects.length >= limit;
  if (mode === "camera" && redraw) renderLive(!windows.grip || paused);
}
function stop() {
  ++epoch;
  worker?.stop();
  worker = undefined;
  controller?.abort();
  controller = undefined;
  ready = busy = queued = false;
  // Release all camera pixels when the session ends.
  sample.width = feed.width = 1;
  sample.height = feed.height = 1;
  resetTracks();
}
function enter(m: typeof mode) {
  mode = m;
  el("scan").hidden = m === "camera";
  paused = false;
  clock = 0;
  bones = true;
  started = performance.now();
  second = started;
  framesCount = 0;
  body.className =
    m === "home" ? "" : m === "camera" ? "active live" : "active";
  controls.hidden = m === "home";
  stats.hidden = debug.hidden = feed.hidden = true;
  el("pause").textContent = "Pause";
  el("overlay").setAttribute("aria-pressed", "true");
  el("status").textContent =
    m === "demo" ? "DEMO · SIMULATED" : m === "camera" ? "LOADING MODELS" : "";
  el("error").textContent = "";
  el("tip").textContent = "";
  scheduler = new Scheduler();
  processed = cameraDraws = 0;
  lastResult = delay = faceMs = handMs = 0;
  resize();
  if (m === "demo") windows.reset();
  else windows.clear();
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
  const t = performance.now();
  faceMs = data.faceMs;
  handMs = data.handMs;
  lastResult = t;
  delay = t - data.t;
  processed++;
  const old = scheduler.resolution;
  scheduler.measure(delay);
  if (old <= 640 !== scheduler.resolution <= 640)
    scene.resize(
      w,
      h,
      Math.min(devicePixelRatio, scheduler.resolution <= 640 ? 1 : 1.5),
    );
  const live = tracking.update(data, sample, { width: w, height: h });
  // Publish pixels and their detections in a single rendering turn. Do not
  // composite a completed inference on top of a newer, still-playing frame.
  if (feed.width !== sample.width || feed.height !== sample.height) {
    feed.width = sample.width;
    feed.height = sample.height;
  }
  present.drawImage(sample, 0, 0);
  feed.hidden = false;
  // Keep the video decoding behind the opaque, frame-matched feed.
  // Some browsers throttle callbacks for display:none video elements.
  video.hidden = false;
  const region = (id: string) => {
    const box = el(id).getBoundingClientRect();
    return box.width
      ? { x: box.x - 7, y: box.y - 10, w: box.width + 14, h: box.height + 20 }
      : undefined;
  };
  if (!dialog.open)
    windows.track(
      live,
      data.t,
      windows.rects.length
        ? { delete: region("remove"), clear: region("clear") }
        : {},
    );
  if (!stats.hidden) stats.dataset.input = windows.state;
  const p = windows.cursor;
  cursor.hidden = !p || dialog.open;
  if (p) {
    cursor.style.transform = "translate(" + p.x + "px," + p.y + "px)";
    cursor.style.setProperty("--progress", windows.progress * 360 + "deg");
    cursor.dataset.action = windows.command ?? windows.state;
  }
  committed = data;
  paint(false);
  renderLive(windows.state === "releasing");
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
      if (id === epoch)
        exit("Camera disconnected. Reconnect it and select Start camera.");
    });
    if (epoch !== id) return;
    enter("camera");
    worker = new Pipeline();
    const preference = new URLSearchParams(location.search).get("delegate");
    await worker.start(
      preference === "gpu" || (preference !== "cpu" && hardwareDelegate()),
    );
    if (id !== epoch) return;
    ready = true;
    el("status").textContent = "LIVE · SIMULATED";
    started = performance.now();
    scheduleFrames(
      video,
      controller.signal,
      () => {
        if (paused) return;
        if (busy) {
          queued = true;
          return;
        }
        void capture();
      },
      75,
    );
  } catch (e) {
    if (id === epoch) {
      console.error(e);
      exit(
        e instanceof DOMException
          ? cameraMessage(e)
          : e instanceof Error
            ? e.message
            : "Camera or tracking unavailable. Check worker and model files.",
      );
    }
  }
}
async function capture() {
  const t = performance.now();
  if (
    busy ||
    paused ||
    !worker ||
    !ready ||
    video.readyState < 2 ||
    !scheduler.due(t)
  )
    return;
  const id = epoch,
    rev = version;
  busy = true;
  queued = false;
  scheduler.admit(t);
  try {
    if (
      sample.width !== video.videoWidth ||
      sample.height !== video.videoHeight
    ) {
      sample.width = video.videoWidth;
      sample.height = video.videoHeight;
      tracking = new Registration();
      windows.resetTracking();
    }
    snapshot.drawImage(video, 0, 0);
    const selected = windows.rects[windows.selected];
    const focus = selected
      ? focusPoint(sample, { width: w, height: h }, selected)
      : undefined;
    const data = await worker.process(sample, t, scheduler.resolution, focus);
    if (id === epoch && !paused && rev === version) result(data);
  } catch (e) {
    if (id === epoch) {
      console.error(e);
      exit(
        e instanceof Error
          ? e.message
          : "Tracking interrupted. Start the camera again.",
      );
    }
  } finally {
    if (id === epoch) {
      busy = false;
      if (queued) void capture();
    }
  }
}
function draw(t: number) {
  frame = requestAnimationFrame(draw);
  if (!scene.accelerated && t - prev < 45) return;
  if (!paused) clock += Math.min(0.1, (t - prev) / 1000);
  prev = t;
  if (mode === "home") {
    if (controller) return;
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
    if (!ready)
      tip =
        t - started > 10000
          ? "Still loading hand and face tracking · Check the connection or select Stop"
          : "Loading local tracking models…";
    else if (!paused && t - (lastResult || started) > 2500)
      tip =
        "Waiting for camera or tracking · If this persists, stop and restart";
    else if (!committed) tip = "Finding your hands and face…";
    else if (windows.command)
      tip =
        windows.command === "clear"
          ? "Hold to clear all windows"
          : "Hold to delete the selected window";
    else if (windows.grip) tip = "Release to place · " + windows.state;
    else if (!paused && t - lastResult > 1200)
      tip = "Waiting for a new camera frame…";
    else tip = liveTip();
  }
  if (!tip && t - started < 10500)
    tip =
      mode === "camera"
        ? "Pinch a border to move or a corner to resize"
        : "Drag empty space to draw or grab a corner to resize";
  if (paused)
    tip = mode === "camera" && !visible ? "Paused · " + liveTip() : "Paused";
  if (el("tip").textContent !== tip) el("tip").textContent = tip;
  framesCount++;
  if (t - second >= 1000) {
    const hz = 1000 / (t - second);
    const fps = Math.round(framesCount * hz),
      inference = (processed * hz).toFixed(1);
    stats.textContent =
      mode === "demo"
        ? "Render  " + fps + " fps · Demo motion"
        : [
            "UI " +
              fps +
              " fps   Scene " +
              (cameraDraws * hz).toFixed(1) +
              " fps",
            "Hand " + inference + " Hz   " + handMs.toFixed(1) + " ms",
            "Face " + inference + " Hz   " + faceMs.toFixed(1) + " ms",
            "Frame → result   " + delay.toFixed(1) + " ms",
            (worker?.delegate ?? "…") +
              " · " +
              scheduler.resolution +
              " px max · " +
              video.videoWidth +
              "×" +
              video.videoHeight,
            "Layer   " +
              (visible ? "pixels detected" : "empty") +
              "   Windows " +
              windows.rects.length,
            "Search  face " +
              (committed?.faceCrop ? "crop" : "full") +
              " / hands " +
              (committed?.handCrop ? "crop" : "full"),
            debugText(tracking, windows),
          ].join("\n");
    second = t;
    framesCount = processed = cameraDraws = 0;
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
frames.onpointercancel = () => {
  if (windows.grip?.owner === -1) {
    windows.release(true);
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
  version++;
  windows.resetTracking();
  cursor.hidden = true;
  paint();
  if (mode === "camera") {
    if (paused) {
      video.pause();
      renderLive(true);
    } else {
      resetTracks();
      video.play().catch(() => exit("Camera playback interrupted."));
    }
  }
  el("pause").textContent = paused ? "Resume" : "Pause";
};
button("reset").onclick = () => {
  if (mode === "camera") windows.clear();
  else windows.reset();
  paint();
};
button("add").onclick = () => {
  windows.add();
  paint();
};
button("row").onclick = () => {
  windows.add("row");
  paint();
};
button("column").onclick = () => {
  windows.add("column");
  paint();
};
button("clear").onclick = () => {
  windows.clear();
  paint();
};
button("remove").onclick = () => {
  windows.remove();
  paint();
};
button("overlay").onclick = () => {
  bones = !bones;
  if (mode === "camera") renderLive(true);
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
button("help").onclick = () => {
  windows.resetTracking();
  cursor.hidden = true;
  dialog.showModal();
};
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
    c: "clear",
    x: "row",
    v: "column",
    delete: "remove",
  };
  if (action[key]) {
    e.preventDefault();
    button(action[key]).click();
  }
  if (key === "h") body.classList.toggle("quiet");
  if (key === "d") {
    stats.hidden = !stats.hidden;
    debug.hidden = stats.hidden;
    if (mode === "camera" && !stats.hidden) debugCanvas(debug, tracking);
  }
  if (key === "]" && windows.rects.length > 1) {
    windows.selected = (windows.selected + 1) % windows.rects.length;
    paint();
  }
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
      minStrip,
    );
    paint();
  }
};
async function init() {
  try {
    scene = await createScene(canvas);
    enter("home");
    if (scene.accelerated) {
      scene.render(demo(w, h, 0, true).head, 1, []);
      if (!measureLayer())
        throw Error(
          "WebGL produced an empty skull layer. Enable graphics acceleration and reload.",
        );
    } else
      el("error").textContent =
        "Live scanning requires WebGL 2. Enable graphics acceleration and reload. Demo only.";
    button("demo").disabled = button("start").disabled = false;
    addEventListener("resize", resize);
    frame = requestAnimationFrame(draw);
  } catch (e) {
    console.error(e);
    el("error").textContent =
      e instanceof Error
        ? e.message
        : "Could not start WebGL or load the skull. Reload and check graphics acceleration.";
  }
}
canvas.addEventListener("webglcontextlost", () => {
  cancelAnimationFrame(frame);
  if (scene) exit("WebGL was lost. Reload to restart the anatomy renderer.");
  button("start").disabled = button("demo").disabled = true;
});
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
