import { fallback } from "./fallback.ts";
import { renderer } from "./render.ts";
import { Camera } from "./camera.ts";
import { clamp, type Point, type Quad } from "./geometry.ts";
import { drawOverlay } from "./overlay.ts";
import { material } from "./material.ts";
import portrait from "./portrait.webp";

const el = <T extends HTMLElement = HTMLButtonElement>(id: string) =>
  document.getElementById(id) as T;
const art = el<HTMLCanvasElement>("art"),
  overlay = el<HTMLCanvasElement>("overlay");
const dlg = el<HTMLElement>("guideTitle").closest("dialog")!;
const ctx = overlay.getContext("2d")!;
const body = document.body,
  image = new Image();
const names = ["Chroma", "Contour", "Thermal", "Liquid", "Foil", "Echo"];
const buttons = Array.from(
  document.querySelectorAll<HTMLButtonElement>("[data-fx]"),
);
const status = el("message");
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
let mode: "home" | "demo" | "camera" = "home";
let gpu: ReturnType<typeof renderer>,
  camera: Camera | null = null;
let trim = 0,
  fx = 0,
  light = false,
  technical = false,
  frozen = false,
  stretch = false,
  blend = 0;
let markers = true,
  skeleton = false,
  capture = false;
const weights = [1, 0, 0, 0, 0, 0];
let demo: Quad;
let w = 0,
  h = 0,
  dpr = 1,
  quality = 1,
  t0 = 0,
  frames = 0,
  ticks = 0,
  fps = 0,
  last = 0,
  clock = 0;
let videoTime = -1,
  freezeAt = 0,
  fadeTimer = 0,
  slow = 0;
let center: Point,
  scale: Point,
  drag: { start: Point; points: Quad; index: number; id: number } | null = null;
const pos = (x: number, y: number) => ({ x, y });
let dirty = true;
function resize() {
  dirty = true;
  const changed = w !== innerWidth || h !== innerHeight;
  w = Math.max(1, innerWidth);
  h = Math.max(1, innerHeight);
  dpr = Math.min(1.7, devicePixelRatio, Math.sqrt(2800000 / (w * h)));
  art.width = Math.max(1, Math.round(w * dpr * quality));
  art.height = Math.max(1, Math.round(h * dpr * quality));
  overlay.width = Math.round(w * dpr);
  overlay.height = Math.round(h * dpr);
  ctx.setTransform(overlay.width / w, 0, 0, overlay.height / h, 0, 0);
  if (changed) drag = null;
  layout(changed);
}
function layout(resetDemo = true) {
  const mobile = w <= h;
  const intro = mode === "home";
  const size = intro
    ? mobile
      ? Math.min(w * 1.15, h * 0.63)
      : Math.min(w * 0.71, h * 1.19)
    : Math.min(w * 1.14, h * 1.08);
  center = intro
    ? mobile
      ? pos(0.535, 0.304)
      : pos(0.755, 0.49)
    : pos(0.54, 0.49);
  scale = pos(w / size, h / size);
  const anchor = (x: number, y: number) =>
    pos(
      Math.max(0.06, Math.min(0.96, center.x + (x - 0.5) / scale.x)),
      Math.max(0.065, Math.min(0.93, center.y + (y - 0.5) / scale.y)),
    );
  if (mode === "demo" && resetDemo)
    demo = [
      anchor(0.15, 0.659),
      anchor(0.027, 0.345),
      anchor(0.746, 0.18),
      anchor(0.8, 0.524),
    ];
}
function wake() {
  dirty = true;
  body.classList.remove("fade");
  clearTimeout(fadeTimer);
  if (mode !== "home" && !dlg.open)
    fadeTimer = window.setTimeout(() => {
      if (!frozen && !technical && !dlg.open && mode !== "home") {
        body.classList.add("fade");
        if (mode === "demo") status.textContent = "";
      }
    }, 4800);
}
function choose(i: number) {
  const n = gpu?.backend === "Canvas 2D" ? 3 : names.length;
  fx = (i + n) % n;
  el("more").textContent = fx >= 3 ? names[fx]! + " ⌄" : "More ⌄";
  el("more").setAttribute("aria-pressed", String(fx >= 3));
  el("palette").hidden = true;
  el("more").setAttribute("aria-expanded", "false");
  buttons.forEach((b, j) => b.setAttribute("aria-pressed", String(j === fx)));
  el("variant").hidden = fx !== 1;
  wake();
}
function updateTools() {
  el("map").textContent = stretch ? "Stretch" : "Window";
  el("variant").textContent = light ? "Light" : "Dark";
  el("freeze").textContent = frozen ? "Resume" : "Freeze";
  el("tech").setAttribute("aria-pressed", String(technical));
  el("tips").setAttribute("aria-pressed", String(markers));
  el("bones").setAttribute("aria-pressed", String(skeleton));
  el("hud").hidden = !technical;
}
function reset() {
  trim = 0;
  markers = true;
  skeleton = capture = false;
  ctx.clearRect(0, 0, w, h);
  el("options").hidden = true;
  el("settings").setAttribute("aria-expanded", "false");
  frozen = technical = light = stretch = false;
  drag = null;
  if (camera) {
    camera.paused = false;
    camera.reset();
    lastProjection = -1;
  }
  layout();
  lastSample = null;
  clock = 0;
  body.classList.remove("conceal");
  choose(0);
  updateTools();
  status.textContent =
    mode === "demo" ? "Drag a circle or move the shape." : "";
}
function change(next: typeof mode, reason = "") {
  camera?.stop();
  lastSample = null;
  lastProjection = -1;
  camera = null;
  const selected = fx;
  mode = next;
  body.dataset.mode = next;
  videoTime = -1;
  art.style.visibility = next === "camera" ? "hidden" : "";
  if (next !== "camera" && image.naturalWidth) gpu.upload(image);
  reset();
  choose(selected);
  status.textContent = reason || status.textContent;
  if (next === "camera") {
    if (gpu.backend === "Canvas 2D") {
      change(
        "home",
        "Camera mode needs WebGL 2. Enable graphics acceleration or try the demo.",
      );
      return;
    }
    status.textContent = "Allow camera access to begin.";
    const session = (camera = new Camera());
    // Show the actual mirrored stream while the first inference is pending.
    art.before(session.video);
    void session.start(
      (error) => {
        if (session === camera) change("home", error);
      },
      (text) => {
        if (session === camera) status.textContent = text;
      },
    );
  }
}
function toggleFreeze() {
  if (camera && !camera.image) return;
  frozen = !frozen;
  if (frozen) freezeAt = performance.now();
  if (camera) {
    camera.paused = frozen;
    if (!frozen) {
      camera.reset();
      lastProjection = -1;
      lastSample = null;
    }
  }
  drag = null;
  status.textContent = frozen ? "Frozen · Press Space to resume" : "";
  updateTools();
  wake();
}
async function full() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    status.textContent = "Fullscreen is unavailable in this view.";
  }
}
function mapping() {
  stretch = !stretch;
  updateTools();
}
function variant() {
  if (fx === 1) {
    light = !light;
    updateTools();
  }
}
function data() {
  technical = !technical;
  updateTools();
  wake();
}
function bind(id: string, fn: () => void) {
  el(id).onclick = (e) => {
    if (e.detail) el(id).blur();
    fn();
    wake();
  };
}
buttons.forEach(
  (b, i) =>
    (b.onclick = (e) => {
      if (e.detail) b.blur();
      choose(i);
    }),
);
bind("camera", () => change("camera"));
bind("demo", () => change("demo"));
bind("exit", () => change("home"));
bind("guide", () => dlg.showModal());
bind("dismiss", () => dlg.close());
bind("freeze", toggleFreeze);
bind("full", full);
bind("reset", reset);
bind("tech", data);
bind("map", mapping);
bind("variant", variant);
function panel(id: string, trigger: string) {
  const panel = el(id);
  panel.hidden = !panel.hidden;
  el(trigger).setAttribute("aria-expanded", String(!panel.hidden));
}
function clean() {
  el("options").hidden = true;
  el("settings").setAttribute("aria-expanded", "false");
  body.classList.toggle("conceal");
}
function shot() {
  if (mode !== "home" && (!camera || camera.image)) capture = true;
}
function save() {
  capture = false;
  art.toBlob((blob) => {
    if (!blob) {
      status.textContent = "Capture unavailable.";
      return;
    }
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "PRISM-" + Date.now() + ".png";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 15000);
  });
}
bind("more", () => panel("palette", "more"));
bind("settings", () => panel("options", "settings"));
bind("tips", () => {
  markers = !markers;
  updateTools();
});
bind("bones", () => {
  skeleton = !skeleton;
  updateTools();
});
bind("clean", clean);
bind("shot", shot);
addEventListener("pointerdown", (e) => {
  const target = e.target as Element;
  if (target === art && body.classList.contains("conceal")) clean();
  if (!target.closest("#palette,#more") && !el("palette").hidden)
    panel("palette", "more");
  if (!target.closest("#settings,#options") && !el("options").hidden)
    panel("options", "settings");
});
dlg.onclose = wake;
addEventListener("keydown", (e) => {
  if (e.altKey || e.ctrlKey || e.metaKey || dlg.open || e.repeat) return;
  if (e.key === " " && document.activeElement?.tagName === "BUTTON") return;
  const key = e.key.toLowerCase();
  wake();
  if (/^[1-6]$/.test(key)) choose(+key - 1);
  else if (key.startsWith("arrow"))
    choose(fx + (["arrowleft", "arrowup"].includes(key) ? -1 : 1));
  else if (key === "f") void full();
  else if (key === "escape") {
    if (!el("palette").hidden) panel("palette", "more");
    else if (!el("options").hidden) panel("options", "settings");
    else if (body.classList.contains("conceal")) clean();
    else if (mode !== "home") change("home");
  } else if (key === "?") dlg.showModal();
  else if (mode === "home") return;
  else if (["+", "=", "-"].includes(key)) {
    trim = Math.max(-1, Math.min(1, trim + (key === "-" ? -0.1 : 0.1)));
  } else if (key === "h") clean();
  else if (key === "i") el("tips").click();
  else if (key === "s") el("bones").click();
  else if (key === "p") shot();
  else if (key === "d") data();
  else if (key === " ") toggleFreeze();
  else if (key === "r") reset();
  else if (key === "m") mapping();
  else if (key === "v") variant();
  else return;
  e.preventDefault();
});
addEventListener("pointermove", wake);
addEventListener("pointerdown", wake);
function pointer(e: PointerEvent) {
  return pos(e.clientX / w, e.clientY / h);
}
overlay.onpointerdown = (e) => {
  if (body.classList.contains("conceal")) {
    body.classList.remove("conceal");
    return;
  }
  if (mode !== "demo" || frozen || drag) return;
  const start = pointer(e);
  const ds = demo.map((p) =>
    Math.hypot((p.x - start.x) * w, (p.y - start.y) * h),
  );
  const min = Math.min(...ds);
  drag = {
    start,
    points: demo,
    index: min < 46 ? ds.indexOf(min) : -1,
    id: e.pointerId,
  };
  overlay.setPointerCapture(e.pointerId);
  status.textContent = "";
};
overlay.onpointermove = (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  const { points, index, start } = drag;
  const p = pointer(e);
  const limit = (d: number, key: "x" | "y") =>
    Math.max(
      -Math.min(...points.map((a) => a[key])),
      Math.min(1 - Math.max(...points.map((a) => a[key])), d),
    );
  const dx = limit(p.x - start.x, "x"),
    dy = limit(p.y - start.y, "y");
  demo = points.map((a, i) =>
    index === -1
      ? pos(a.x + dx, a.y + dy)
      : i === index
        ? pos(clamp(p.x), clamp(p.y))
        : a,
  ) as Quad;
};
overlay.onlostpointercapture = () => {
  drag = null;
};
function diagnostics(
  now: number,
  kind: string,
  sample: ReturnType<Camera["hands"]["frame"]> | null,
) {
  if (!technical || body.classList.contains("conceal") || now - lastHud < 180)
    return;
  lastHud = now;
  const fmt = (p: Point) => Math.round(p.x * w) + "," + Math.round(p.y * h);
  const lines = [
    gpu.backend +
      "  ·  " +
      names[fx] +
      "  /  " +
      kind +
      "  ·  " +
      art.width +
      "×" +
      art.height,
    "Render " +
      fps.toFixed(1) +
      " fps   " +
      (camera
        ? "Track " + camera.fps.toFixed(1) + " fps  " + camera.backend
        : "Pointer demo"),
  ];
  if (camera && sample) {
    const age = Math.max(0, performance.now() - camera.captured);
    lines.push(
      "Inference " +
        camera.inference?.toFixed(1) +
        " ms   Frame age " +
        Math.round(age) +
        " ms",
      (frozen ? "Frozen" : sample.state) +
        "   " +
        camera.hands.detected +
        " detected   " +
        camera.skipped +
        " skipped",
      "CSS px    raw  →  filtered  →  anchor",
    );
    sample.live.forEach((hand, i) => {
      if (!hand) return;
      lines.push(
        (i ? "B" : "A") +
          " · " +
          hand.side +
          " label " +
          Math.round(hand.score * 100) +
          "%" +
          (hand.closed ? " · pinch" : "") +
          (hand.time < camera!.captured ? " · held" : ""),
      );
      for (const j of [4, 8]) {
        const anchor = sample.quad?.[i ? (j === 4 ? 3 : 2) : j === 4 ? 0 : 1];
        lines.push(
          j +
            "  " +
            fmt(sample.map(hand.points[j]!)) +
            " → " +
            fmt(sample.map(hand.filtered[j]!)) +
            " → " +
            (anchor ? fmt(anchor) : "—"),
        );
      }
    });
  }
  el("hud").textContent = lines.join("\n");
}
let lastKind = "none",
  lastSample: ReturnType<Camera["hands"]["frame"]> | null = null;
let lastProjection = -1,
  lastWidth = 0,
  lastHeight = 0;
let raf = 0,
  lastHud = 0;
function draw(now: number) {
  const dt = Math.min(250, Math.max(0, now - last));
  last = now;
  if (!t0) {
    t0 = now;
    frames = ticks = 0;
  }
  if (now - t0 >= 1000) {
    fps = (frames * 1000) / (now - t0);
    // With a stationary camera frame skipped draws are intentional.
    // Size the canvas using the browser cadence, not detector throughput.
    const cadence = (ticks * 1000) / (now - t0);
    frames = ticks = 0;
    t0 = now;
    slow =
      cadence < 46
        ? Math.max(0, slow) + 1
        : cadence > 57
          ? Math.min(0, slow) - 1
          : 0;
    if (slow <= -8 && quality < 1) {
      quality = Math.min(1, quality + 0.08);
      slow = 0;
      resize();
    }
    if (gpu.backend !== "Canvas 2D" && slow >= 2 && quality > 0.64) {
      quality = Math.max(0.62, quality * 0.82);
      slow = 0;
      resize();
    }
  }
  ticks++;
  // Only the mirrored video is visible during startup. Do not submit
  // draws with the old portrait texture while waiting for a camera pair.
  if (camera && !camera.image) {
    raf = requestAnimationFrame(draw);
    return;
  }
  // Without a new bitmap, only controls, capture and loss can change live pixels.
  if (
    camera &&
    camera.captured === videoTime &&
    !dirty &&
    !capture &&
    (frozen ||
      !lastSample?.quad ||
      camera.sampleTime(performance.now()) === videoTime)
  ) {
    diagnostics(now, lastKind, lastSample);
    raf = requestAnimationFrame(draw);
    return;
  }
  dirty = false;
  frames++;
  if (mode === "demo" && !frozen && gpu.backend !== "Canvas 2D")
    clock += dt * 0.001;
  const k = reduced || mode === "camera" ? 1 : 1 - Math.exp(-dt / 90);
  for (let i = 0; i < weights.length; i++) {
    const v = weights[i]!;
    weights[i] = v + ((i === fx ? 1 : 0) - v) * k;
  }
  blend += (+stretch - blend) * k;
  let points: Point[] = mode === "demo" ? demo : [],
    dots: Point[] = points,
    opacity = 1,
    origin = center,
    zoom = scale;
  let sample: ReturnType<Camera["hands"]["frame"]> | null = null;
  if (mode === "camera" && camera) {
    const image = camera.image;
    if (camera.ready && image) {
      if (videoTime !== camera.captured) {
        gpu.upload(image);
        art.style.visibility = "";
        videoTime = camera.captured;
        lastProjection = -1;
      }
      const { width, height } = image;
      const s = Math.max(w / width, h / height);
      zoom = pos(-w / (width * s), h / (height * s));
      origin = pos(0.5, 0.5);
      const timestamp = frozen ? freezeAt : performance.now();
      const projectionTime = camera.sampleTime(timestamp);
      if (
        projectionTime === lastProjection &&
        lastWidth === w &&
        lastHeight === h &&
        lastSample
      )
        sample = lastSample;
      else {
        sample = camera.hands.frame(projectionTime, image, {
          width: w,
          height: h,
        });
        lastWidth = w;
        lastHeight = h;
        lastProjection = projectionTime;
      }
      points = sample.quad ?? [];
      dots = points;
      opacity = sample.fade;
      const msg = frozen ? "Frozen · Press Space to resume" : "";
      if (msg !== status.textContent) status.textContent = msg;
    }
  }
  const kind = gpu.draw({
    ...material(points, sample, w, h, trim),
    clock: mode === "demo" && !reduced ? clock : 0,
    points,
    center: origin,
    scale: zoom,
    weights,
    opacity,
    light,
    stretch: blend,
  });
  lastKind = kind;
  lastSample = sample;
  if (capture) save();
  if (!body.classList.contains("conceal"))
    drawOverlay(
      ctx,
      w,
      h,
      dots,
      points,
      sample,
      technical,
      mode === "demo",
      opacity,
      markers,
      skeleton,
    );
  diagnostics(now, kind, sample);
  raf = requestAnimationFrame(draw);
}
function stop() {
  camera?.stop();
  cancelAnimationFrame(raf);
  gpu?.close();
}
function fail(error: unknown) {
  stop();
  status.textContent =
    error instanceof Error
      ? error.message
      : "Graphics unavailable. Reload to retry.";
  el("camera").disabled = el("demo").disabled = true;
}
art.addEventListener("webglcontextlost", (e) => {
  e.preventDefault();
  fail(Error("Graphics connection lost. Reload to restart."));
});
addEventListener("resize", resize);
document.addEventListener("fullscreenchange", resize);
addEventListener("pagehide", stop);
addEventListener("pageshow", (e) => {
  if (e.persisted) location.reload();
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden && camera)
    change("home", "Camera stopped while the page was hidden.");
  t0 = frames = 0;
});
async function start() {
  el("camera").disabled = el("demo").disabled = true;
  gpu = art.getContext("webgl2", {
    alpha: false,
    antialias: true,
    depth: false,
    powerPreference: "high-performance",
  })
    ? renderer(art)
    : fallback(art);
  el("more").hidden = gpu.backend === "Canvas 2D";
  image.src = portrait;
  await image.decode();
  resize();
  change("home");
  el("camera").disabled = el("demo").disabled = false;
  raf = requestAnimationFrame(draw);
}
start().catch(fail);
if (import.meta.hot) import.meta.hot.dispose(stop);
