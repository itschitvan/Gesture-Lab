import { camera } from "./camera.mjs";
import { Tracker, cover } from "./tracking.mjs";
import { Instrument, tips } from "./instrument.mjs";
import { Harp } from "./audio.mjs";
import { cameraMessage } from "../../packages/camera/index.ts";
const $ = (q) => document.querySelector(q),
  canvas = $("canvas:last-of-type"),
  c = canvas.getContext("2d"),
  feed = $("#feed"),
  bg = feed.getContext("2d"),
  diag = $("pre"),
  video = $("video");
let W,
  H,
  session,
  audio,
  active,
  paused,
  muted,
  erase,
  locked,
  tracker,
  hands = [],
  lastFrame = 0,
  delegate = "",
  ms = 0,
  age = 0,
  frames = 0,
  updates = 0,
  last = 0,
  hider,
  notes = 0;
const harp = new Instrument(innerWidth, innerHeight, play);
function volume() {
  audio?.volume(muted ? 0 : $("input").value / 100);
  $("#mute").textContent = muted ? "Unmute" : "Mute";
}
function play(s, u, power, delay = 0) {
  if (!running()) return;
  notes++;
  s.waves.push({ u, power, t: performance.now() + delay });
  if (!muted) audio.pluck(s, u, Math.abs(power), delay, $("select").value);
}
function reset() {
  harp.resetMotion();
  hands = [];
  tracker = new Tracker();
}
function resize() {
  W = harp.w = innerWidth;
  H = harp.h = innerHeight;
  const r = Math.min(devicePixelRatio, 2);
  for (const layer of [canvas, feed]) {
    layer.width = Math.round(W * r);
    layer.height = Math.round(H * r);
    layer
      .getContext("2d")
      .setTransform(layer.width / W, 0, 0, layer.height / H, 0, 0);
  }
  reset();
}
resize();
addEventListener("resize", resize);
video.onresize = reset;
function running() {
  return active && !paused && !$("dialog").open;
}
function present(data, device) {
  const { frame, t } = data;
  const crop = cover(W, H, frame.width, frame.height);
  bg.save();
  bg.translate(W / 2, H / 2);
  bg.scale(-1, 1);
  bg.drawImage(
    frame,
    -crop.width / 2,
    -crop.height / 2,
    crop.width,
    crop.height,
  );
  bg.restore();
  frame.close();
  if (!active) activate("Camera");
  hands = tracker.update(data, t, crop);
  harp.update(hands, t, erase, locked);
  lastFrame = performance.now();
  delegate = device;
  ms = data.ms;
  age = lastFrame - t;
  updates++;
}
function controls() {
  clearTimeout(hider);
  document.body.classList.remove("quiet");
  if (running() && !erase)
    hider = setTimeout(() => document.body.classList.add("quiet"), 3200);
}
function mode() {
  $("#mode").textContent = erase
    ? "Delete · Click or pinch a string"
    : locked
      ? "LYRA / Play only"
      : active === "Camera"
        ? "LYRA  /  Pinch to draw"
        : "LYRA  /  Drag to draw · Hover to play";
  $("#erase").setAttribute("aria-pressed", String(erase));
  $("#lock").setAttribute("aria-pressed", String(locked));
  controls();
}
function activate(type) {
  active = type;
  paused = erase = locked = false;
  notes = frames = updates = ms = age = 0;
  last = performance.now();
  document.body.className = "play";
  $("#pause").textContent = "Pause";
  $("main").hidden = $("footer").hidden = true;
  $("nav").hidden = false;
  mode();
}
function exit(message = "Camera frames stay on your device.", keep = false) {
  session?.abort();
  session = null;
  active = null;
  paused = false;
  reset();
  if (!keep) {
    harp.strings = [];
    harp.history = [];
  }
  audio?.silence();
  audio?.ctx.close();
  audio = null;
  bg.clearRect(0, 0, W, H);
  clearTimeout(hider);
  document.body.className = "";
  $("dialog").close();
  $("nav").hidden = diag.hidden = true;
  $("main").hidden = $("footer").hidden = false;
  $("#mode").textContent = "Experiment  01 / 03";
  $("#status").textContent = message;
  $("#start").disabled = false;
}
async function start(cam) {
  session?.abort();
  session = new AbortController();
  const { signal } = session;
  try {
    audio ??= new Harp();
    await audio.ctx.resume();
    if (signal.aborted) return;
    volume();
    reset();
    if (!cam) {
      activate("Pointer");
      return;
    }
    $("#start").disabled = true;
    $("#status").textContent = "Allow camera access · Loading local tracking…";
    await camera(
      video,
      signal,
      present,
      (msg) => exit(msg, true),
      () => !paused && !$("dialog").open,
    );
  } catch (e) {
    if (!signal.aborted) exit(cameraMessage(e), true);
  }
}
$("#start").onclick = () => start(true);
$("#demo").onclick = () => start(false);
$("#exit").onclick = () => exit();
$("#pause").onclick = () => {
  paused = !paused;
  reset();
  audio.silence();
  $("#pause").textContent = paused ? "Resume" : "Pause";
  controls();
};
$("#undo").onclick = () => harp.undo();
$("#reset").onclick = () => {
  harp.edit([]);
  audio.silence();
  erase = locked = false;
  mode();
};
$("#lock").onclick = () => {
  locked = !locked;
  erase = false;
  reset();
  mode();
};
$("#erase").onclick = () => {
  erase = !erase;
  locked = false;
  reset();
  mode();
};
$("#mute").onclick = () => {
  muted = !muted;
  volume();
};
$("input").oninput = volume;
$("#debug").onclick = () => (diag.hidden = !diag.hidden);
$("#full").onclick = async () => {
  try {
    await (document.fullscreenElement
      ? document.exitFullscreen()
      : document.documentElement.requestFullscreen());
  } catch {
    $("#full").textContent = "Use F11";
  }
};
$("#help").onclick = () => {
  reset();
  audio.silence();
  $("dialog").showModal();
  controls();
};
$("dialog button").onclick = () => $("dialog").close();
$("dialog").onclose = controls;
addEventListener("pagehide", () => exit());
document.onvisibilitychange = () => {
  if (document.hidden) exit(undefined, true);
};
addEventListener("pointermove", () => {
  if (active) controls();
});
addEventListener("pointerdown", () => {
  if (active) {
    controls();
    audio.ctx.resume();
  }
});
addEventListener("keydown", (e) => {
  if (
    !active ||
    e.repeat ||
    $("dialog").open ||
    e.target.matches("select,input")
  )
    return;
  audio.ctx.resume();
  const k = e.key.toLowerCase();
  if (k === " " && e.target.matches("button:focus-visible")) return;
  const action = { " ": "pause", m: "mute", z: "undo", f: "full", d: "debug" }[
    k
  ];
  if (action) {
    e.preventDefault();
    $("#" + action).click();
  }
  if (k === "h") {
    clearTimeout(hider);
    document.body.classList.toggle("quiet");
  }
  if (k === "escape") {
    erase = false;
    mode();
  }
  if (/^[1-9]$/.test(k) && harp.strings[k - 1])
    play(harp.strings[k - 1], 0.5, 0.7);
});
const point = (e) => ({ x: e.clientX, y: e.clientY });
canvas.onpointerdown = (e) => {
  if (!running()) return;
  if (erase) {
    harp.remove(point(e));
    return;
  }
  if (active !== "Pointer" || locked) return;
  canvas.setPointerCapture(e.pointerId);
  harp.cursors.clear();
  harp.drafts.set(e.pointerId, { a: point(e), b: point(e) });
};
canvas.onpointermove = (e) => {
  if (!running() || active !== "Pointer" || erase) return;
  const d = harp.drafts.get(e.pointerId);
  if (d) d.b = point(e);
  else harp.move(e.pointerId, point(e), e.timeStamp);
};
canvas.onpointerup = (e) => {
  if (active !== "Pointer") return;
  const d = harp.drafts.get(e.pointerId);
  if (!d) return;
  d.b = point(e);
  if (Math.hypot(d.a.x - d.b.x, d.a.y - d.b.y) < 6) {
    const hit = harp.nearest(d.b);
    if (hit) play(hit.s, hit.u, 0.7);
  } else harp.finish(d);
  harp.drafts.delete(e.pointerId);
};
canvas.onlostpointercapture = (e) => {
  if (active === "Pointer") harp.drafts.delete(e.pointerId);
};
function dot(x, y, r, color) {
  c.fillStyle = color;
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fill();
}
function intro(t) {
  const mobile = W < 680;
  c.save();
  if (mobile) {
    c.translate(-0.32 * W, 0);
    c.scale(1, 0.5);
  }
  c.globalCompositeOperation = "lighter";
  const gradient = c.createLinearGradient(0.44 * W, 0, W, 0);
  gradient.addColorStop(0, "#45558600");
  gradient.addColorStop(0.33, "#79dafa");
  gradient.addColorStop(0.67, "#a491fb");
  gradient.addColorStop(1, "#ffbc8a");
  c.strokeStyle = gradient;
  for (let j = 0; j < 120; j++) {
    const u = j / 120;
    c.globalAlpha = j % 15 === 0 ? 0.94 : 0.17;
    c.lineWidth = j % 15 === 0 ? 1.25 : 0.65;
    c.beginPath();
    for (let k = 0; k <= 180; k++) {
      const x = k / 180,
        y =
          0.48 +
          0.35 * Math.sin(5 * x + u * 2.8 + t * 0.00033) * Math.sin(3.14 * x) +
          0.14 * (u - 0.5);
      const px = W * (0.42 + 0.69 * x),
        py = y * H;
      c.lineTo(px, py);
      if (j % 15 === 0 && k === 55 + j / 3) {
        c.stroke();
        dot(px, py, 2.5, "#e4eeff");
        c.beginPath();
        c.moveTo(px, py);
      }
    }
    c.stroke();
  }
  c.restore();
}
function string(s, t, preview = false) {
  const a = harp.screen(s.a),
    b = harp.screen(s.b),
    dx = b.x - a.x,
    dy = b.y - a.y,
    len = Math.hypot(dx, dy);
  const color = erase
    ? "#ffac96"
    : preview
      ? "#fff3b2"
      : "hsl(" + (184 + (90 * (s.a.x + s.b.x)) / 2) + " 100% 82%)";
  c.save();
  c.translate(a.x, a.y);
  c.rotate(Math.atan2(dy, dx));
  s.waves = s.waves.filter((w) => t - w.t < 1250);
  const modes = new Float32Array(11);
  for (const w of s.waves) {
    const age = (t - w.t) / 1000;
    if (age < 0) continue;
    for (let n = 1; n <= 10; n++)
      modes[n] +=
        (Math.min(31, len * 0.16) *
          w.power *
          Math.sin(Math.PI * n * w.u) *
          Math.cos((38 + Math.sqrt(s.f)) * n * age) *
          Math.exp(-(4 + 0.46 * n) * age)) /
        (n * n);
  }
  c.beginPath();
  c.moveTo(0, 0);
  if (s.waves.length)
    for (let j = 1; j < 100; j++) {
      let y = 0;
      for (let n = 1; n <= 10; n++)
        y += modes[n] * Math.sin((Math.PI * n * j) / 100);
      c.lineTo((len * j) / 100, y);
    }
  c.lineTo(len, 0);
  // Local translucent strokes avoid a full blur pass per string and endpoint.
  c.strokeStyle = color;
  c.globalAlpha = 0.10;
  c.lineWidth = 9;
  c.stroke();
  c.globalAlpha = 0.20;
  c.lineWidth = 4;
  c.stroke();
  c.globalAlpha = 1;
  c.lineWidth = preview ? 2 : 1.5;
  c.stroke();
  c.lineWidth = 0.65;
  c.strokeStyle = "white";
  c.stroke();
  for (const x of [0, len]) {
    c.globalAlpha = 0.25;
    dot(x, 0, preview ? 10 : 7, color);
    c.globalAlpha = 1;
    dot(x, 0, preview ? 6 : 4, color);
    dot(x, 0, 2, "white");
  }
  for (const w of s.waves) {
    const f = (t - w.t) / 360;
    if (f < 0 || f >= 1) continue;
    c.globalAlpha = 1 - f;
    for (const sign of [-1, 1]) {
      const x = w.u + sign * f;
      if (x >= 0 && x <= 1) dot(x * len, 0, 3, "white");
    }
  }
  c.restore();
  if (s.length < 0.038) return;
  c.save();
  c.textAlign = "center";
  c.font = "italic 14px Georgia";
  c.strokeStyle = "rgba(0,0,0,.48)";
  c.lineWidth = 2;
  c.strokeText(s.name, (a.x + b.x) / 2, (a.y + b.y) / 2 - 10);
  c.fillStyle = "white";
  c.fillText(s.name, (a.x + b.x) / 2, (a.y + b.y) / 2 - 10);
  c.restore();
}
function render(t) {
  requestAnimationFrame(render);
  c.clearRect(0, 0, W, H);
  if (!active) {
    if (!session) intro(t);
    return;
  }
  if (
    active === "Camera" &&
    running() &&
    t - lastFrame > 300 &&
    (hands.length || harp.drafts.size)
  )
    reset();
  for (const s of harp.strings) string(s, t);
  for (const d of harp.previews()) string(harp.line(d.a, d.b), t, true);
  for (const h of hands) {
    if (!diag.hidden)
      for (const [i, p] of h.p.entries()) {
        dot(p.x, p.y, 2, "orange");
        c.fillStyle = "white";
        c.fillText(i, p.x + 3, p.y);
      }
    for (const i of tips) {
      const p = h.points[i];
      dot(p.x, p.y, i === 8 ? 9 : 5, h.closed ? "#ffcf6877" : "#8cdcff55");
      dot(p.x, p.y, i === 8 ? 3 : 2, "white");
    }
  }
  if (paused) {
    c.fillStyle = "#060919aa";
    c.fillRect(0, 0, W, H);
    c.fillStyle = "white";
    c.fillText("PAUSED  /  Space to resume", W / 2 - 80, H / 2);
  }
  frames++;
  if (t - last >= 1000) {
    diag.textContent = [
      active + " " + (active === "Camera" ? delegate : ""),
      Math.round((1000 * frames) / (t - last)) +
        " render fps · " +
        Math.round((1000 * updates) / (t - last)) +
        " tracking fps",
      ms.toFixed(1) +
        " ms inference · " +
        age.toFixed(1) +
        " ms sample to result",
      harp.strings.length +
        " strings · " +
        notes +
        " notes · " +
        audio.ctx.state,
      ...hands.map(
        (h) =>
          "#" +
          h.id +
          " " +
          (erase
            ? "delete"
            : harp.pair
              ? "stretch"
              : h.closed
                ? "pinch"
                : "play") +
          " " +
          h.ratio.toFixed(2) +
          " · handedness " +
          (h.score?.toFixed(2) ?? "n/a") +
          " · index " +
          Math.round(h.points[8].x) +
          "," +
          Math.round(h.points[8].y),
      ),
    ].join("\n");
    frames = updates = 0;
    last = t;
  }
}
requestAnimationFrame(render);
