import { fallback } from "./fallback.ts";
import { renderer } from "./render.ts";
import { Camera } from "./camera.ts";
import { clamp, dist, type Point, type Quad } from "./geometry.ts";
import { drawOverlay } from "./overlay.ts";
import portrait from "./portrait.webp";

const el = <T extends HTMLElement = HTMLButtonElement>(id: string) =>
  document.getElementById(id) as T;
const art = el<HTMLCanvasElement>("art"),
  overlay = el<HTMLCanvasElement>("overlay");
const dlg = el<HTMLElement>("guideTitle").closest("dialog")!;
const ctx = overlay.getContext("2d")!;
const body = document.body,
  image = new Image();
const names = ["Chroma", "Contour", "Thermal"];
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
let weights = [1, 0, 0],
  quad: Quad,
  home: Quad;
let w = 0,
  h = 0,
  dpr = 1,
  quality = 1,
  t0 = 0,
  frames = 0,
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
function resize() {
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
  layout();
}
function layout() {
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
  home = [
    anchor(0.15, 0.659),
    anchor(0.027, 0.345),
    anchor(0.746, 0.18),
    anchor(0.8, 0.524),
  ];
}
function wake() {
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
  fx = (i + 3) % 3;
  buttons.forEach((b, j) => b.setAttribute("aria-pressed", String(j === fx)));
  el("variant").hidden = fx !== 1;
  wake();
}
function updateTools() {
  el("map").textContent = stretch ? "Stretch" : "Window";
  el("variant").textContent = light ? "Light" : "Dark";
  el("freeze").textContent = frozen ? "Resume" : "Freeze";
  el("tech").setAttribute("aria-pressed", String(technical));
  el("hud").hidden = !technical;
}
function reset() {
  trim = 0;
  frozen = technical = light = stretch = false;
  drag = null;
  if (camera) {
    camera.paused = false;
    camera.hands.slots = [null, null];
  }
  layout();
  quad = home;
  clock = 0;
  body.classList.remove("conceal");
  choose(0);
  updateTools();
  status.textContent =
    mode === "demo" ? "Drag a circle or move the shape." : "";
}
function change(next: typeof mode, reason = "") {
  camera?.stop();
  camera = null;
  const selected = fx;
  mode = next;
  body.dataset.mode = next;
  videoTime = -1;
  if (image.naturalWidth) gpu.upload(image);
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
  if (camera && !camera.ready) return;
  frozen = !frozen;
  if (frozen) freezeAt = performance.now();
  if (camera) camera.paused = frozen;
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
dlg.onclose = wake;
addEventListener("keydown", (e) => {
  if (e.altKey || e.ctrlKey || e.metaKey || dlg.open || e.repeat) return;
  if (e.key === " " && document.activeElement?.tagName === "BUTTON") return;
  const key = e.key.toLowerCase();
  wake();
  if (/^[123]$/.test(key)) choose(+key - 1);
  else if (key.startsWith("arrow"))
    choose(fx + (["arrowleft", "arrowup"].includes(key) ? -1 : 1));
  else if (key === "f") void full();
  else if (key === "escape") {
    if (body.classList.contains("conceal")) body.classList.remove("conceal");
    else if (mode !== "home") change("home");
  } else if (key === "?") dlg.showModal();
  else if (mode === "home") return;
  else if (["+", "=", "-"].includes(key)) {
    trim = Math.max(-1, Math.min(1, trim + (key === "-" ? -0.1 : 0.1)));
  } else if (key === "h") body.classList.toggle("conceal");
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
  if (mode === "home" || frozen || drag || camera) return;
  const start = pointer(e);
  const ds = quad.map((p) =>
    Math.hypot((p.x - start.x) * w, (p.y - start.y) * h),
  );
  const min = Math.min(...ds);
  drag = {
    start,
    points: quad,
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
  quad = points.map((a, i) =>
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
  if (!technical || now - lastHud < 180) return;
  lastHud = now;
  const fmt = (v: Point) => v.x.toFixed(3) + " " + v.y.toFixed(3);
  const lines = [
    gpu.backend + " / trim " + Math.round(trim * 100) + "%",
    names[fx] + " / " + kind + " / " + art.width + "×" + art.height,
    fps
      ? fps.toFixed(1) + " loop fps · " + (1000 / fps).toFixed(1) + " ms mean"
      : "Measuring…",
    camera
      ? "Hands " +
        camera.hands.detected +
        " · Inference " +
        (camera.inference?.toFixed(1) ?? "—") +
        " ms"
      : "Demo · pointer",
  ];
  if (sample)
    sample.live.forEach((hand, i) => {
      if (!hand) return;
      lines.push(
        (i ? "B" : "A") +
          " · " +
          hand.side +
          " label " +
          Math.round(hand.score * 100) +
          "%",
      );
      for (const j of [4, 8])
        lines.push(
          j +
            " " +
            fmt(sample.map(hand.points[j]!)) +
            " → " +
            fmt(sample.map(j === 4 ? hand.thumb : hand.index)),
        );
    });
  el("hud").textContent = lines.join("\n");
}
let raf = 0,
  lastHud = 0;
function draw(now: number) {
  const dt = Math.min(250, Math.max(0, now - last));
  last = now;
  if (!t0) {
    t0 = now;
    frames = -1;
  }
  frames++;
  if (now - t0 >= 1000) {
    fps = (frames * 1000) / (now - t0);
    frames = 0;
    t0 = now;
    slow = fps < 28 ? slow + 1 : 0;
    if (gpu.backend !== "Canvas 2D" && slow >= 2 && quality > 0.64) {
      quality = Math.max(0.62, quality * 0.82);
      slow = 0;
      resize();
    }
  }
  if (!frozen && gpu.backend !== "Canvas 2D") clock += dt * 0.001;
  const k = reduced ? 1 : 1 - Math.exp(-dt / 90);
  weights = weights.map((v, i) => v + ((i === fx ? 1 : 0) - v) * k);
  blend += (+stretch - blend) * k;
  let points: Point[] = quad,
    dots: Point[] = quad,
    opacity = 1,
    origin = center,
    zoom = scale;
  let sample: ReturnType<Camera["hands"]["frame"]> | null = null;
  if (mode === "home") {
    points = home.map((p, i) =>
      reduced || gpu.backend === "Canvas 2D"
        ? p
        : pos(
            p.x + 0.007 * Math.sin(clock * 0.76 + i),
            p.y + 0.014 * Math.sin(clock * 0.9 + i * 2),
          ),
    );
    dots = points;
  } else if (camera) {
    points = [];
    dots = [];
    const video = camera.video;
    if (camera.ready && video.readyState >= 2 && video.videoWidth > 0) {
      if (videoTime < 0 || (!frozen && video.currentTime !== videoTime)) {
        gpu.upload(video);
        videoTime = video.currentTime;
      }
      const width = video.videoWidth,
        height = video.videoHeight,
        s = Math.max(w / width, h / height);
      zoom = pos(-w / (width * s), h / (height * s));
      origin = pos(0.5, 0.5);
      sample = camera.hands.frame(
        frozen ? freezeAt : performance.now(),
        { width, height },
        { width: w, height: h },
      );
      points = sample.quad ?? [];
      dots = sample.quad ?? sample.dots;
      opacity = sample.fade;
      const msg = frozen
        ? "Frozen · Press Space to resume"
        : !points.length
          ? dots.length
            ? "Bring your other hand into view."
            : "Raise both hands with thumbs and index fingers apart."
          : points.some((p) => p.x < 0 || p.x > 1 || p.y < 0 || p.y > 1)
            ? "Move your fingers toward the centre."
            : "";
      if (msg !== status.textContent) status.textContent = msg;
    }
  }
  const [a, b, c, d] = points;
  let strength = 0,
    angle = 0;
  if (a && b && c && d) {
    const px = (p: Point) => pos(p.x * w, p.y * h);
    strength = clamp(
      (dist(px(a), px(b)) + dist(px(c), px(d))) / (Math.min(w, h) * 0.78),
    );
    const dx = (d.x + c.x - b.x - a.x) * w,
      dy = (d.y + c.y - b.y - a.y) * h;
    angle = Math.atan2(dy, dx);
  }
  if (sample?.live[0] && sample.live[1])
    strength = (sample.live[0].gap + sample.live[1].gap) * 0.5;
  strength = clamp(strength + trim);
  const kind = gpu.draw({
    points,
    center: origin,
    scale: zoom,
    angle,
    strength,
    weights,
    opacity,
    light,
    stretch: blend,
  });
  drawOverlay(ctx, w, h, dots, points, sample, technical, !camera, opacity);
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
  image.src = portrait;
  await image.decode();
  resize();
  change("home");
  el("camera").disabled = el("demo").disabled = false;
  raf = requestAnimationFrame(draw);
}
start().catch(fail);
if (import.meta.hot) import.meta.hot.dispose(stop);
