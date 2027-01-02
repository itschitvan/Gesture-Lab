import test from "node:test";
import assert from "node:assert/strict";
import { Tracker, cover, distance } from "./tracking.mjs";
import { Instrument, sweep, pitch } from "./instrument.mjs";
const pt = (x, y) => ({ x, y });
const hand = (id, x, y, closed) => ({
  id,
  points: Array(21).fill(pt(x, y)),
  p: Array(21).fill(pt(x, y)),
  center: pt(x, y),
  side: id === 1 ? "Left" : "Right",
  score: 0.96,
  size: 80,
  rawRatio: closed ? 0.08 : 0.7,
  ratio: closed ? 0.08 : 0.7,
  depthGap: 0,
  closed,
});
const setup = () => {
  const events = [],
    h = new Instrument(1000, 600, (...e) => events.push(e));
  return { events, h };
};
test("empty, independent angled drafts, release, delete, undo and recreate", () => {
  const { h, events } = setup();
  assert.deepEqual(h.strings, []);
  for (const x of [50, 650]) {
    h.update([hand(1, x, 20, false)], -40);
    h.update([hand(1, x, 20, true)], 0);
    h.update([hand(1, x + 200, 220, true)], 40);
    assert.equal(h.previews().length, 1);
    h.update([hand(1, x + 230, 245, false)], 80);
    h.update([hand(1, x + 230, 245, false)], 120);
  }
  assert.equal(h.strings.length, 2);
  assert.ok(distance(h.screen(h.strings[1].b), pt(850, 220)) < 1e-6);
  assert.equal(events.length, 2);
  assert.ok(h.remove(pt(150, 120)));
  assert.equal(h.strings.length, 1);
  h.undo();
  assert.equal(h.strings.length, 2);
  h.edit([]);
  h.finish({ a: pt(40, 100), b: pt(40, 350) });
  assert.equal(h.strings.length, 1);
  h.w = 500;
  assert.deepEqual(h.screen(h.strings[0].a), pt(20, 100));
  assert.ok(pitch(0.1).f > pitch(0.5).f);
});
test("loss cancels a paired stretch and reopening cannot commit it", () => {
  const { h } = setup();
  const both = (x, closed = true) => [
    hand(1, x, 200, closed),
    hand(2, 900, 200, closed),
  ];
  h.update(both(550, false), 0);
  h.update(both(550), 40);
  h.update(both(130), 80);
  assert.equal(h.previews().length, 1);
  h.update([], 120);
  h.update(both(160, false), 160);
  h.update(both(160, false), 200);
  assert.equal(h.previews().length, 0);
  assert.equal(h.strings.length, 0);
});
test("sweeps locate oblique contact and reject extensions, rest, loss and cooldown", () => {
  const state = {},
    a = pt(0, 0),
    b = pt(100, 100);
  sweep(state, pt(0, 100), 0, a, b, 3);
  const e = sweep(state, pt(100, 0), 20, a, b, 3);
  assert.equal(e.u, 0.5);
  assert.deepEqual(e.contact, pt(50, 50));
  const { h, events } = setup();
  h.finish({ a: pt(100, 200), b: pt(800, 200) });
  events.length = 0;
  for (let i = 0; i < 100; i++) h.move(0, pt(300, 200 + 2 * (-1) ** i), i * 30);
  h.move(1, pt(850, 50), 0);
  h.move(1, pt(850, 450), 32);
  h.move(2, pt(200, 50), 0);
  h.move(2, pt(200, 450), 300);
  assert.equal(events.length, 0);
  h.move(3, pt(200, 50), 0);
  h.move(3, pt(200, 350), 32);
  h.move(3, pt(200, 50), 60);
  assert.equal(events.length, 1);
});
test("both hands pluck different strings, no sound across a missing sample", () => {
  const { h, events } = setup();
  for (const x of [80, 620]) h.finish({ a: pt(x, 200), b: pt(x + 230, 200) });
  events.length = 0;
  const at = (y) => [hand(1, 100, y, false), hand(2, 680, y, false)];
  h.update(at(100), 0);
  h.update(at(300), 40);
  assert.equal(events.length, 2);
  h.update([], 60);
  h.update(at(100), 155);
  assert.equal(events.length, 2);
});
test("cover mirror and crop in CSS pixels", () => {
  const c = cover(1000, 500, 640, 480);
  assert.deepEqual(c.point(pt(0.25, 0.5)), pt(750, 250));
  assert.equal(c.point(pt(1, 0)).y, -125);
  assert.equal(cover(500, 1000, 640, 480).point(pt(0.5, 0.5)).x, 250);
});
test("IDs survive reordered crossing, pinch thresholds and a brief loss", () => {
  const tracker = new Tracker();
  function update(t, list) {
    return tracker.update(
      {
        landmarks: list.map(([x, side, ratio]) => {
          const l = Array(21).fill(pt(x, 0));
          l[9] = pt(x, 100);
          l[4] = pt(x + ratio * 100, 0);
          return l;
        }),
        handedness: list.map(([x, side]) => [
          { categoryName: side, score: 0.95 },
        ]),
      },
      t,
      { point: (p) => p },
    );
  }
  const ids = update(0, [
    [300, "L", 0.2],
    [500, "R", 0.8],
  ]).map((h) => h.id);
  const next = update(40, [
    [440, "R", 0.8],
    [360, "L", 0.2],
  ]);
  assert.ok(next[1].closed);
  const crossing = update(80, [
    [385, "R", 0.8],
    [415, "L", 0.38],
  ]);
  assert.equal(crossing[1].id, ids[0]);
  assert.ok(crossing[1].closed);
  assert.equal(crossing[0].points.length, 21);
  update(120, []);
  const recovered = update(160, [[475, "L", 0.65]])[0];
  assert.equal(recovered.id, ids[0]);
  assert.ok(recovered.gap);
  assert.equal(update(200, [[500, "L", 0.65]])[0].closed, false);
  assert.ok(distance(recovered.points[8], pt(500, 0)) < 7);
});
test("release freezes endpoints and holding cannot start a second span", () => {
  const { h } = setup();
  const left = hand(1, 150, 100, true),
    right = hand(2, 720, 100, true);
  h.update([hand(1, 200, 100, false), hand(2, 650, 100, false)], 0);
  h.update([hand(1, 200, 100, true), hand(2, 650, 100, true)], 40);
  h.update([left, right], 80);
  for (const t of [120, 160]) h.update([hand(1, 200, 150, false), right], t);
  assert.equal(h.strings.length, 1);
  assert.equal(h.strings[0].b.x, 0.72);
  h.update([left, right], 200);
  assert.equal(h.previews().length, 0);
  h.update([left, right], 240, true);
  assert.equal(h.strings.length, 0);
});
test("play lock prevents drawing and still detects pinched sweeps", () => {
  const { h, events } = setup();
  h.finish({ a: pt(100, 200), b: pt(800, 200) });
  events.length = 0;
  for (const [t, y] of [
    [0, 100],
    [40, 300],
  ])
    h.update([hand(2, 200, y, true)], t, false, true);
  assert.equal(h.previews().length, 0);
  assert.equal(events.length, 1);
});
