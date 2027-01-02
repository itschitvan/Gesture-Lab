import { test } from "node:test";
import assert from "node:assert/strict";
import { Matrix4, Quaternion, Euler, Scene } from "three";
import {
  Scanner,
  dist,
  limit,
  minStrip,
} from "../apps/spectra/volume/scanner.ts";
import { HandTracks, Registration } from "../apps/spectra/volume/tracking.ts";
import {
  modelAnchors,
  projectAnchor,
  headPose,
} from "../apps/spectra/volume/pose.ts";
import { silhouette } from "../apps/spectra/volume/occlusion.ts";
import { Scheduler } from "../apps/spectra/volume/scheduler.ts";
const pt = (x, y, z = 0) => ({ x, y, z });
function hand(x, y, closed = true, id = 1) {
  const p = Array.from({ length: 21 }, () => pt(x, y + 50));
  p[0] = pt(x, y + 140);
  p[5] = pt(x - 40, y + 50);
  p[17] = pt(x + 40, y + 50);
  const gap = closed ? 6 : 32;
  p[4] = pt(x - gap, y);
  p[8] = pt(x + gap, y);
  return { id, p };
}
function scanner() {
  const s = new Scanner();
  s.resize(1000, 600);
  return s;
}
function stroke(s, x, y, x2, y2) {
  for (const h of [
    hand(x, y, false),
    hand(x, y),
    hand(x, y),
    hand(x2, y2),
    hand(x2, y2, false),
  ])
    s.track([h]);
}
test("air drawing from every direction persists across release and hand loss", () => {
  const s = scanner();
  stroke(s, 470, 420, 140, 60);
  stroke(s, 600, 90, 880, 330);
  assert.deepEqual(s.rects, [
    { x: 140, y: 60, w: 330, h: 360 },
    { x: 600, y: 90, w: 280, h: 240 },
  ]);
  s.track([]);
  assert.equal(s.rects.length, 2);
  stroke(s, 140, 180, 200, 150);
  assert.equal(s.selected, 0);
  assert.equal(s.rects[0].x, 200);
  assert.equal(s.rects[1].x, 600);
  stroke(s, 530, 390, 560, 330);
  assert.equal(s.rects[0].h, 300);
});
test("narrow horizontal and vertical grips stay attached through resize", () => {
  const s = scanner();
  stroke(s, 20, 90, 420, 94);
  stroke(s, 532, 355, 534, 45);
  assert.equal(s.rects[0].h, minStrip);
  assert.equal(s.rects[1].w, minStrip);
  stroke(s, 20, 100, 42, 120);
  assert.equal(s.rects[0].x + s.rects[0].w, 420);
  s.resize(340, 720);
  for (const r of s.rects) {
    assert.ok(r.x + r.w <= 340 && r.y + r.h <= 720);
  }
});
test("three independent strips, cancel, delete, maximum count and clear", () => {
  const s = scanner();
  for (let i = 0; i < 3; i++) s.add("row");
  assert.ok(s.rects[1].y > s.rects[0].y + s.rects[0].h);
  s.begin(-1, pt(10, 10));
  s.move(pt(75, 99));
  s.release(true);
  assert.equal(s.rects.length, 3);
  s.remove();
  assert.equal(s.rects.length, 2);
  for (let i = 0; i < 10; i++) s.add();
  assert.equal(s.rects.length, limit);
  s.clear();
  assert.deepEqual(s.rects, []);
});
test("closed fist, entering pinched, short tap, and ordinary interior pinch do not draw", () => {
  const s = scanner();
  s.track([hand(100, 90)]);
  s.track([hand(200, 200)]);
  assert.equal(s.rects.length, 0);
  stroke(s, 100, 90, 105, 92);
  assert.equal(s.rects.length, 0);
  s.track([hand(120, 200, false)]);
  for (const x of [120, 160, 200]) {
    const f = hand(x, 200);
    f.p[0] = pt(x, 230);
    s.track([f]);
  }
  assert.equal(s.rects.length, 0);
  s.reset();
  const before = structuredClone(s.rects);
  stroke(s, 500, 240, 800, 200);
  assert.deepEqual(s.rects, before);
});
test("confirmation requires time and separates pinch owners", () => {
  const s = scanner();
  s.track([hand(60, 60, false)], 0);
  s.track([hand(60, 60)], 30);
  s.track([hand(175, 120)], 55);
  assert.equal(s.state, "confirming");
  assert.equal(s.rects.length, 0);
  s.track([hand(200, 190), hand(760, 210, true, 2)], 90);
  assert.equal(s.state, "creating");
  assert.equal(s.rects[0].w, 140);
  s.track([hand(742, 235, true, 2)], 110);
  assert.equal(s.state, "tracking lost");
  s.track([hand(205, 195)], 144);
  assert.equal(s.state, "reacquiring");
  s.track([hand(212, 202)], 178);
  assert.equal(s.rects[0].w, 152);
  s.track([], 202);
  s.track([], 400);
  s.track([hand(512, 500)], 437);
  assert.equal(s.rects[0].w, 152);
  assert.equal(s.grip, undefined);
});
test("pinch dwell deletes only on confirmation and can clear all", () => {
  const s = scanner();
  s.add();
  s.add();
  const targets = {
    delete: { x: 40, y: 520, w: 60, h: 60 },
    clear: { x: 160, y: 520, w: 70, h: 60 },
  };
  let t = 0;
  function hold(x, ms) {
    s.track([hand(x, 540, false)], (t += 40), targets);
    for (let i = 0; i <= ms; i += 50)
      s.track([hand(x, 540)], (t += 50), targets);
  }
  hold(60, 400);
  assert.equal(s.rects.length, 2);
  hold(60, 700);
  assert.equal(s.rects.length, 1);
  s.add();
  hold(180, 1000);
  assert.equal(s.rects.length, 0);
});
const detected = (x, side) => ({ p: hand(x, 100).p, side, confidence: 0.95 });
test("two hands retain identity through reordered results, crossing and dropout", () => {
  const tr = new HandTracks();
  const [a, b] = tr.update([detected(250, "Left"), detected(520, "Right")], 0);
  const frame = tr.update([detected(422, "Right"), detected(340, "Left")], 35);
  assert.deepEqual(
    frame.map((h) => h.id),
    [b.id, a.id],
  );
  const next = tr.update([detected(416, "Left"), detected(354, "Right")], 70);
  assert.deepEqual(
    next.map((h) => h.id),
    [a.id, b.id],
  );
  tr.update([detected(304, "Right")], 105);
  assert.equal(tr.update([detected(498, "Left")], 139)[0].id, a.id);
  assert.notEqual(tr.update([detected(498, "Left")], 440)[0].id, a.id);
});
test("normalized video → mirrored cover with depth, and stale or invalid data", () => {
  const r = new Registration(),
    source = { width: 1280, height: 720 },
    view = { width: 600, height: 600 };
  const h = hand(480, 120, false).p.map((a) =>
    pt(a.x / 1280, a.y / 720, -0.02),
  );
  const input = { t: 33, hands: [h], sides: ["Right"], scores: [0.99] };
  const p = r.update(input, source, view)[0];
  assert.equal(p.side, "Left");
  assert.equal(p.p.length, 21);
  assert.ok(Math.abs(p.p[0].x - 433.3333) < 0.001);
  assert.ok(Math.abs(p.p[0].z - 21.3333) < 0.001);
  assert.equal(r.update({ ...input, t: 32 }, source, view).length, 0);
  h[5].x = NaN;
  assert.equal(r.update({ ...input, t: 67 }, source, view).length, 0);
});
test("calibrated pinhole skull reprojects sockets, nose, cheeks and moving jaw under compound rotations", () => {
  const lens = { cx: 640, cy: 360, focal: 1300 };
  for (const angle of [-0.65, -0.2, 0, 0.4, 0.65]) {
    const q = new Quaternion().setFromEuler(new Euler(0.18, angle, 0.2, "YXZ"));
    const h = {
      ...lens,
      x: 695,
      y: 280,
      scale: 840,
      heightScale: 875,
      q,
      jaw: 0.42,
    };
    const face = Array.from({ length: 478 }, () => pt(0, 0));
    const anchors = modelAnchors(h.jaw).map((a) => projectAnchor(h, a));
    for (const [i, index] of [33, 362, 1, 234, 454, 152].entries())
      face[index] = anchors[i];
    face[133] = face[33];
    face[263] = face[362];
    const m = new Matrix4()
      .makeRotationFromQuaternion(new Quaternion(q.x, -q.y, -q.z, q.w))
      .toArray();
    const fit = headPose(face, m, h.jaw, lens);
    assert.ok(Math.max(...fit.residuals) < 2, JSON.stringify(fit.residuals));
    assert.ok(dist(projectAnchor(h, modelAnchors(0)[5]), anchors[5]) > 12);
  }
});
test("hand occlusion covers palm and each finger and drops out with detection", () => {
  const scene = new Scene(),
    mask = silhouette(scene);
  mask.update(hand(120, 55).p, true);
  const mesh = scene.children[0];
  assert.equal(mesh.material.colorWrite, false);
  assert.equal(mesh.geometry.index.count, 132);
  assert.ok(mesh.renderOrder < 0);
  assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite));
  mask.update([], false);
  assert.equal(mesh.visible, false);
  mask.dispose();
});
test("adaptive scheduler backs off under load and recovers", () => {
  const s = new Scheduler();
  for (let i = 0; i < 36; i++) s.measure(93);
  assert.equal(s.resolution, 512);
  s.admit(200);
  assert.equal(s.due(231), false);
  for (let i = 0; i < 90; i++) s.measure(12);
  assert.equal(s.resolution, 896);
  assert.equal(s.due(231), true);
});
test("a closing fist cancels a pending draw before it travels", () => {
  const s = scanner();
  s.track([hand(100, 50, false)]);
  s.track([hand(100, 50, true)]);
  const fist = hand(201, 61);
  fist.p[0] = pt(201, 206);
  fist.p[9] = pt(201, 64);
  s.track([fist]);
  s.track([hand(302, 92, true)]);
  s.track([]);
  assert.equal(s.rects.length, 0);
});
test("consistent slow samples retain ownership but an absent hand expires", () => {
  const tr = new HandTracks();
  let last;
  for (let i = 0; i < 6; i++)
    last = tr.update([detected(200 + i * 7, "Right")], 340 * i)[0];
  const next = tr.update([detected(246, "Right")], 2040)[0];
  assert.equal(next.id, last.id);
  tr.update([], 2380);
  assert.notEqual(tr.update([detected(246, "Right")], 2720)[0].id, next.id);
});
