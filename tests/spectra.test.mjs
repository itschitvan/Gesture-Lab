import test from "node:test";
import assert from "node:assert/strict";
import {
  handWindow,
  twoHandWindow,
  facePose,
  opacityAt,
  interpolatePose,
  interpolateRect,
  demoRect,
} from "../apps/spectra/geometry.ts";
const view = { width: 900, height: 600 };
function hand(x, y) {
  const p = Array.from({ length: 21 }, () => ({ x, y }));
  p[0] = { x, y: y + 60 };
  p[9] = { x, y };
  p[4] = { x: x - 7, y };
  p[8] = { x: x + 7, y: y + 5 };
  return p;
}
test("single-hand window is clamped and remains usable near stage edges", () => {
  const a = handWindow(hand(899, 599), view);
  assert.ok(a);
  assert.ok(
    a.x >= 0 && a.y >= 0 && a.x + a.w <= view.width && a.y + a.h <= view.height,
  );
  assert.ok(a.w >= 100 && a.h >= 78);
  assert.equal(handWindow([], view), null);
});
test("two-hand window uses index fingertips and tolerates crossed hand order", () => {
  const a = hand(150, 140),
    b = hand(450, 380);
  const rect = twoHandWindow([a, b], view);
  assert.deepEqual(rect, { x: 157, y: 145, w: 300, h: 240 });
  assert.deepEqual(twoHandWindow([b, a], view), rect);
  assert.equal(twoHandWindow([a], view), null);
});
test("two-hand pinches cannot generate a negative or out-of-bounds rectangle", () => {
  const same = twoHandWindow([hand(890, 590), hand(890, 590)], view);
  assert.ok(same && same.w >= 90 && same.h >= 76);
  assert.ok(same.x + same.w <= 900 && same.y + same.h <= 600);
});
test("face registration translation, scale and roll match landmarks", () => {
  const points = Array(478);
  points[33] = { x: 100, y: 140 };
  points[263] = { x: 180, y: 200 };
  points[1] = { x: 114, y: 201 };
  points[13] = { x: 140, y: 215 };
  points[14] = { x: 140, y: 225 };
  const pose = facePose(points);
  assert.ok(pose);
  assert.ok(Math.abs(pose.scale - 100) < 1e-9);
  assert.ok(Math.abs(pose.angle - Math.atan2(60, 80)) < 1e-9);
  assert.ok(pose.jaw > 0 && pose.jaw <= 0.23);
  [points[33], points[263]] = [points[263], points[33]];
  assert.deepEqual(facePose(points), pose);
  assert.equal(facePose([]), null);
});
test("stale hand and face layers fade independently", () => {
  assert.equal(opacityAt(100, 150), 1);
  assert.equal(opacityAt(100, 220), 1);
  assert.ok(Math.abs(opacityAt(100, 330) - 0.5) < 1e-9);
  assert.equal(opacityAt(100, 440), 0);
  assert.equal(opacityAt(-Infinity, 100), 0);
  assert.equal(opacityAt(330, 350), 1);
});
test("smoothing follows the shortest roll arc and interpolates geometry", () => {
  const p = interpolatePose(
    { x: 0, y: 0, scale: 1, angle: 3.12 },
    { x: 10, y: 10, scale: 5, angle: -3.12 },
    0.5,
  );
  assert.equal(p.x, 5);
  assert.equal(p.scale, 3);
  assert.ok(Math.abs(p.angle - Math.PI) < 0.03);
  assert.deepEqual(
    interpolateRect(
      { x: 0, y: 0, w: 100, h: 100 },
      { x: 100, y: 50, w: 150, h: 150 },
      0.5,
    ),
    { x: 50, y: 25, w: 125, h: 125 },
  );
});
test("offline pointer/keyboard window fits narrow viewport", () => {
  const r = demoRect({ x: -5, y: 200 }, { width: 100, height: 80 }, 272);
  assert.deepEqual(r, { x: 0, y: 0, w: 100, h: 80 });
});
