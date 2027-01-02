import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveLens } from "../apps/prism/tracking.ts";

const size = { width: 960, height: 540 },
  aspect = size.width / size.height;
// Construct 21 landmarks in the camera plane. Local coordinates are
// relative to the palm, so rotating a hand doesn't change the gesture.
function hand(x, direction, type = "frame", angle = 0, y = 0.54) {
  const joints = [
    [0, 1],
    [0.4, 0.85],
    [0.8, 0.55],
    [1.13, 0.4],
    [1.55, 0.29],
    [0.5, 0],
    [0.51, -0.55],
    [0.53, -0.91],
    [0.54, -1.3],
  ];
  for (let i = 0; i < 3; i++) {
    const p = 0.18 - 0.34 * i;
    joints.push([p, 0], [p, -0.33], [p + 0.04, 0.05], [p + 0.06, 0.31]);
    if (type === "palm" || (type === "peace" && i === 0))
      joints.splice(-3, 3, [p, -0.5], [p, -0.8], [p, -1.06]);
  }
  if (type === "pinch") joints.splice(3, 2, [1.1, -0.06], [1.15, -0.54]);
  if (type === "pinch")
    joints.splice(6, 3, [0.68, -0.42], [0.93, -0.6], [1.16, -0.54]);
  if (type === "fist")
    joints.splice(
      4,
      5,
      [0.2, 0.32],
      [0.5, 0],
      [0.57, -0.22],
      [0.49, 0.15],
      [0.4, 0.32],
    );
  if (type === "point") joints[4] = [0.27, 0.18];
  const c = Math.cos(angle),
    s = Math.sin(angle);
  return {
    side: direction === 1 ? "Left" : "Right",
    score: 0.96,
    points: joints.map(([u, v]) => ({
      x: x + (direction * (u * c - v * s) * 0.16) / aspect,
      y: y + (u * s + v * c) * 0.16,
    })),
  };
}
function pair(type = "frame") {
  return [hand(0.74, -1, type), hand(0.26, 1, type)];
}
function step(lens, input, t, view = size) {
  lens.feed(input, t, aspect);
  return lens.frame(t, size, view);
}
function blank(s) {
  assert.equal(s.quad, null);
  assert.equal(s.fade, 0);
  assert.deepEqual(s.dots, []);
  assert.deepEqual(s.live, [null, null]);
}
function registered(s, view = size) {
  assert.equal(s.state, "paired");
  const scale = Math.max(view.width / size.width, view.height / size.height);
  for (const [i, slot, j] of [
    [0, 0, 4],
    [1, 0, 8],
    [2, 1, 8],
    [3, 1, 4],
  ]) {
    const p = s.live[slot].points[j],
      q = s.quad[i];
    const error = Math.hypot(
      (q.x - 0.5) * view.width + (p.x - 0.5) * size.width * scale,
      (q.y - 0.5) * view.height - (p.y - 0.5) * size.height * scale,
    );
    assert.ok(error < 6, "projection error " + error);
  }
}
test("zero, alternating single hands, fists, open palms, pointing, V signs and closed pinches stay clean", () => {
  const lens = new LiveLens();
  let time = 0;
  blank(lens.frame(0, size, size));
  for (const kind of ["palm", "fist", "point", "peace", "pinch"]) {
    const [a, b] = pair(kind);
    for (const input of [
      [],
      [pair()[0]],
      [pair()[1]],
      [a, b],
      [a, b],
      [a, b],
    ]) {
      blank(step(lens, input, (time += 33)));
    }
    if (kind !== "pinch")
      for (let i = 0; i < 3; i++)
        blank(step(lens, [a, pair()[1]], (time += 33)));
  }
});
test("random distractors plus isolated valid snapshots cannot arm a lens", () => {
  let seed = 97;
  const rand = () =>
    (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 2 ** 32;
  const lens = new LiveLens();
  for (let i = 0; i < 1500; i++) {
    const kind = ["fist", "palm", "point", "peace"][Math.floor(rand() * 4)];
    const hands = [
      hand(0.5 + rand() * 0.3, -1, kind, rand() * 6),
      hand(0.2 + rand() * 0.3, 1, "frame", rand() * 6),
    ];
    blank(step(lens, i % 4 ? hands : pair(), i * 33));
  }
});
test("bad confidence, broken joints, duplicate detections and out-of-frame tips disarm immediately", () => {
  for (const alter of [
    (a) => (a.score = 0.51),
    (a) => (a.score = NaN),
    (a) => (a.points[8].x = NaN),
    (a) => (a.points[4].x = 1.01),
    (a) => a.points.pop(),
    (a) => a.points.fill({ x: 0.5, y: 0.5 }),
    (a, b) => Object.assign(a, b),
  ]) {
    const lens = new LiveLens(),
      input = pair();
    blank(step(lens, pair(), 0));
    registered(step(lens, pair(), 33));
    alter(...input);
    blank(step(lens, input, 66));
    blank(step(lens, input, 99));
  }
});
test("two framing hands can rotate, pull apart immediately and close either or both corners", () => {
  const lens = new LiveLens();
  blank(step(lens, pair(), 0));
  for (let i = 1; i <= 8; i++) {
    const a = hand(0.74 + 0.016 * i, -1, "frame", i * 0.12),
      b = hand(0.26 - 0.016 * i, 1, "frame", -i * 0.11);
    registered(step(lens, i % 2 ? [b, a] : [a, b], 33 * i));
  }
  registered(step(lens, pair(), 320));
  registered(step(lens, [pair("pinch")[0], pair()[1]], 360));
  registered(step(lens, pair("pinch"), 400));
  blank(step(lens, pair("palm"), 440));
  blank(step(lens, pair("pinch"), 480));
});
test("crossing, reversing, changing result order and resizing preserve physical endpoints", () => {
  const lens = new LiveLens();
  for (let i = 0; i <= 20; i++) {
    const x = 0.75 - 0.05 * (10 - Math.abs(10 - i));
    const a = hand(x, -1, "frame", 0, 0.48),
      b = hand(1 - x, 1, "frame", 0, 0.62);
    const s = step(lens, i % 2 ? [b, a] : [a, b], i * 33);
    if (i) {
      registered(s);
      assert.equal(s.live[0].side, a.side);
      const view = { width: 760, height: 520 };
      registered(lens.frame(i * 33, size, view), view);
    }
  }
  blank(lens.frame(660, size, { width: 260, height: 850 }));
  registered(lens.frame(660, size, size));
});
test("only the last complete pair fades on loss. Re-entry starts from fresh observations", () => {
  const lens = new LiveLens();
  blank(step(lens, pair(), 0));
  const s = step(lens, pair(), 33);
  registered(s);
  const loss = step(lens, [hand(0.55, -1)], 66);
  assert.deepEqual(loss.quad, s.quad);
  assert.ok(loss.fade > 0 && loss.fade < 1);
  assert.ok(step(lens, [], 100).fade < loss.fade);
  blank(lens.frame(133, size, size));
  blank(step(lens, pair(), 140));
  registered(step(lens, pair(), 170));
  blank(step(lens, pair("fist"), 205));
  blank(step(lens, pair(), 245));
  blank(step(lens, pair(), 885));
  registered(step(lens, pair(), 920));
  blank(step(lens, [hand(0.4, -1), pair()[1]], 953));
  blank(step(lens, pair(), 986));
  registered(step(lens, pair(), 1019));
  lens.feed([], 1000, aspect);
  registered(lens.frame(1019, size, size));
});

test("a foreshortened thumb sustains an existing frame without starting one", () => {
  const lens = new LiveLens();
  const angled = pair();
  const p = angled[0].points;
  p[4] = { x: p[5].x - (0.42 * 0.16) / aspect, y: p[5].y };
  p[2] = { x: p[5].x, y: p[5].y + 0.08 };
  blank(step(lens, angled, 0));
  blank(step(lens, angled, 33));
  blank(step(lens, pair(), 66));
  registered(step(lens, pair(), 99));
  registered(step(lens, angled, 132));
  blank(step(lens, pair("point"), 165));
});
