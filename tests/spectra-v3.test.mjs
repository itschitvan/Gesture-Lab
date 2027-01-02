import { test } from "node:test";
import assert from "node:assert/strict";
import { project } from "../packages/gestures/index.ts";
import { focusPoint, restore, Search } from "../apps/spectra/volume/search.ts";
import { Scanner } from "../apps/spectra/volume/scanner.ts";
import { HandTracks, Registration } from "../apps/spectra/volume/tracking.ts";

const source = { width: 960, height: 540 };
const point = (x, y, z = 0) => ({ x, y, z });
function palm(x, gap) {
  const p = Array.from({ length: 21 }, () => point(x, 180));
  p[0] = point(x, 280);
  p[4] = point(x - gap / 2, 120);
  p[8] = point(x + gap / 2, 120);
  p[5] = point(x - 40, 180);
  p[17] = point(x + 40, 180);
  return { id: 1, p, side: "Right", confidence: 0.96 };
}

test("search stays on a hit, then revisits the full field on loss and resize", () => {
  const search = new Search();
  const focus = { x: 900, y: 270 };
  const full = search.next(source, focus);
  assert.deepEqual(full, { x: 0, y: 0, w: 960, h: 540 });
  search.observe(full, false);
  const square = search.next(source, focus);
  assert.deepEqual(square, { x: 420, y: 0, w: 540, h: 540 });
  search.observe(square, true);
  assert.deepEqual(search.next(source, { x: 0, y: 0 }), square);
  search.observe(square, false);
  assert.deepEqual(search.next(source, focus), full);
  search.observe(full, false);
  assert.equal(search.next({ width: 1280, height: 720 }, focus).w, 1280);
});

test("crop, depth and mirrored cover are inverse even away from center", () => {
  for (const view of [
    { width: 540, height: 900 },
    { width: 1100, height: 540 },
  ]) {
    const rect = { x: 72, y: 110, w: 82, h: 24 };
    const f = focusPoint(source, view, rect);
    const r = { x: f.x - 100, y: f.y - 100, w: 200, h: 200 };
    const [restored] = restore([point(0.5, 0.5, -0.12)], r, source);
    const p = project(restored, source, view);
    assert.ok(Math.abs(p.x - 113) < 1e-6 && Math.abs(p.y - 122) < 1e-6);
    assert.equal(restored.z, -24 / 960);
  }
});
test("off-screen and half-closed entries cannot seed a window", () => {
  const s = new Scanner();
  s.resize(960, 540);
  for (const h of [
    palm(155, 32),
    palm(155, 10),
    palm(241, 10),
    palm(330, 10),
    palm(-120, 70),
    palm(-100, 10),
    palm(90, 10),
  ])
    s.track([h]);
  assert.equal(s.rects.length, 0);
  s.track([palm(140, 70)]);
  s.track([palm(140, 10)]);
  s.track([palm(330, 10)]);
  s.track([palm(330, 70)]);
  assert.deepEqual(s.rects, [{ x: 140, y: 120, w: 190, h: 22 }]);
});
test("variable consecutive sampling retains the drawer, then a real miss releases it", () => {
  const tracks = new HandTracks(),
    s = new Scanner();
  s.resize(960, 540);
  let t = 0,
    owner;
  for (const [dt, x, gap] of [
    [0, 100, 68],
    [200, 100, 68],
    [200, 100, 68],
    [180, 100, 68],
    [185, 100, 10],
    [540, 125, 9],
    [225, 169, 8],
    [500, 212, 10],
  ]) {
    t += dt;
    const live = tracks.update([palm(x, gap)], t);
    owner ??= live[0].id;
    assert.equal(live[0].id, owner);
    s.track(live, t);
  }
  assert.equal(s.rects.length, 1);
  assert.equal(s.rects[0].w, 112);
  s.track(tracks.update([], t + 80), t + 80);
  s.track(tracks.update([palm(358, 8)], t + 410), t + 410);
  assert.equal(s.grip, undefined);
  assert.equal(s.rects[0].w, 112);
});
test("one missing part never borrows an older detection from another frame", () => {
  const r = new Registration();
  const norm = palm(560, 60).p.map((v) => point(v.x / 960, v.y / 540));
  const obs = { hands: [norm], sides: ["Left"], scores: [0.98] };
  r.update({ ...obs, t: 10 }, source, source);
  assert.equal(r.hands.tracks[0].seen, r.time);
  r.update({ ...obs, hands: [], t: 42 }, source, source);
  assert.equal(r.hands.tracks.filter((h) => h.seen === r.time).length, 0);
  assert.equal(r.rawFace.length, 0);
  r.update({ ...obs, t: 80 }, source, source);
  assert.equal(r.hands.tracks[0].seen, r.time);
});
