import { test } from "node:test";
import assert from "node:assert/strict";
import {
  Scanner,
  adjust,
  hit,
  pinch,
  smooth,
} from "../apps/spectra/volume/scanner.ts";
import { headPose } from "../apps/spectra/volume/scene.ts";
import { Matrix4 } from "three";
import { project } from "../packages/gestures/index.ts";
const pt = (x, y) => ({ x, y, z: 0 });
test("mirrored cover across camera formats", () => {
  for (const [width, height] of [
    [390, 844],
    [1440, 900],
    [1920, 1080],
    [700, 700],
  ]) {
    for (const [vw, vh] of [
      [640, 480],
      [1280, 720],
      [480, 640],
    ]) {
      const map = (p) =>
        project(p, { width: vw, height: vh }, { width, height });
      assert.deepEqual(map(pt(0.5, 0.5)), { x: width / 2, y: height / 2 });
      assert.ok(map(pt(0, 0)).x >= width - 0.001);
      assert.ok(map(pt(1, 1)).y >= height - 0.001);
    }
  }
});
test("synthetic eye fit stays centered and stable through yaw", () => {
  for (const angle of [0, 0.3, 0.785, -0.785]) {
    const c = Math.cos(angle),
      face = Array.from({ length: 478 }, () => pt(0, 0));
    face[33] = face[133] = pt(300 + 78.5 * c, 200);
    face[362] = face[263] = pt(300 - 78.5 * c, 200);
    const pose = headPose(
      face,
      new Matrix4().makeRotationY(angle).toArray(),
      0,
    );
    assert.ok(Math.abs(pose.scale - 1000) < 0.001);
    assert.equal(pose.x, 300);
    assert.ok(Math.abs(pose.q.y + Math.sin(angle / 2)) < 0.0001);
  }
});
test("head roll reflects across the mirrored video axis", () => {
  const face = Array.from({ length: 478 }, () => pt(1, 1));
  face[33] = pt(171, 10);
  const pose = headPose(face, new Matrix4().makeRotationZ(0.3).toArray(), 0.7);
  assert.ok(Math.abs(pose.q.z + Math.sin(0.15)) < 1e-5);
  assert.equal(pose.jaw, 0.7);
});
test("overlap selects topmost and ignores interior pinch", () => {
  const rs = [
    { x: 10, y: 10, w: 250, h: 200 },
    { x: 20, y: 20, w: 250, h: 200 },
  ];
  assert.equal(hit(rs, pt(22, 25)).index, 1);
  assert.equal(hit(rs, pt(130, 100), true), undefined);
});
test("corner clamps and retains opposite anchor", () => {
  const r = { x: 100, y: 100, w: 200, h: 100 };
  assert.deepEqual(adjust(r, hit([r], r), 999, -60, 800, 600), {
    x: 232,
    y: 40,
    w: 68,
    h: 160,
  });
});
const hand = (x, gap) => {
  const p = Array.from({ length: 21 }, () => pt(x, 100));
  p[0] = pt(x, 200);
  p[4] = pt(x - gap / 2, 100);
  p[8] = pt(x + gap / 2, 100);
  return { id: 1, p };
};
test("pinch thresholds depend on current state", () => {
  assert.equal(pinch(hand(50, 34).p, false), false);
  assert.equal(pinch(hand(50, 34).p, true), true);
});
test("require an open frame, retain ownership and release on loss", () => {
  const w = new Scanner();
  w.resize(800, 600);
  w.rects = [{ x: 100, y: 40, w: 200, h: 120 }];
  w.track([hand(100, 10)]);
  assert.equal(w.grip, undefined);
  w.track([hand(100, 50)]);
  w.track([hand(100, 10)]);
  w.track([hand(155, 12), { ...hand(110, 11), id: 2 }]);
  assert.equal(w.rects[0].x, 155);
  w.track([]);
  assert.equal(w.grip, undefined);
  w.track([hand(100, 0)]);
  assert.equal(w.rects[0].x, 155);
});
test("cancel and rotate to portrait", () => {
  const w = new Scanner();
  w.resize(1280, 720);
  w.reset();
  const r = { ...w.rects[0] };
  w.begin(-1, r);
  w.move(pt(10, 10));
  w.release(true);
  assert.deepEqual(w.rects[0], r);
  w.resize(360, 760);
  assert.ok(w.rects[0].x + w.rects[0].w <= 360);
});
test("filter reduces small jitter and resets on large gaps", () => {
  const a = smooth([pt(0, 0)], [pt(2, 2)], 17)[0];
  assert.ok(a.x > 0 && a.x < 1);
  assert.equal(smooth([a], [pt(3, 0)], 200)[0].x, 3);
});
