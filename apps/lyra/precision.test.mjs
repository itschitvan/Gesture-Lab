// Synthetic landmarks for deterministic intent tests. No fixtures enter the app.
import test from "node:test";
import assert from "node:assert/strict";
import { Tracker, cover } from "./tracking.mjs";
import { Instrument } from "./instrument.mjs";
const sample = (x, r = 0.75, y = 220, side = "Left", score = 0.99, z = 0) => ({
  x,
  r,
  y,
  side,
  score,
  z,
});
const left = (x, r = 0.08, y) => sample(x, r, y);
const right = (x, r = 0.08, y) => sample(x, r, y, "Right");
function observation(hands) {
  const pt = (x, y, z = 0) => ({ x: 1 - x / 1000, y: y / 600, z });
  return {
    landmarks: hands.map(({ x, y, r, z }) => {
      const p = Array.from({ length: 21 }, () => pt(x, y + 60));
      p[0] = pt(x, y + 150);
      p[9] = pt(x, y + 50);
      p[5] = pt(x - 40, y + 55);
      p[17] = pt(x + 40, y + 55);
      p[4] = pt(x + r * 100, y, z);
      p[8] = pt(x, y);
      return p;
    }),
    handedness: hands.map(({ side, score }) => [{ categoryName: side, score }]),
  };
}
function run(sequence, step = 33) {
  const tracker = new Tracker(),
    inst = new Instrument(1000, 600, () => {});
  const crop = cover(1000, 600, 1000, 600);
  let first = -1;
  for (const [i, frame] of sequence.entries()) {
    const hands = tracker.update(observation([frame].flat()), i * step, crop);
    inst.update(hands, i * step);
    if (inst.strings.length && first < 0) first = i;
  }
  return { count: inst.strings.length, first };
}
const open = [sample(220), sample(220)];
const drag = [...open, left(220), left(250), left(310), left(350)];
const release = [sample(350), sample(350), sample(350)];
const both = (x, y, r = 0.08) => [left(x, r), right(y, r)];
const pair = [
  both(330, 600, 0.7),
  both(330, 600, 0.7),
  both(330, 600),
  both(300, 650),
  both(270, 700),
];
const finish = [both(270, 700, 0.7), both(270, 700, 0.7), both(270, 700, 0.7)];
const negatives = {
  "open brush": Array.from({ length: 40 }, (_, i) =>
    sample(330 + 100 * Math.sin(i), 0.72, 210 + 80 * Math.cos(i)),
  ),
  "random open motion": Array.from({ length: 80 }, (_, i) =>
    sample(
      240 + ((i * 73) % 500),
      0.33 + ((i * 17) % 50) / 100,
      100 + ((i * 67) % 300),
    ),
  ),
  "near pinch": [
    ...open,
    left(220, 0.26),
    left(255, 0.26),
    left(310, 0.26),
    ...release,
  ],
  jitter: [
    ...open,
    ...Array.from({ length: 50 }, (_, i) => left(220 + (-1) ** i * 5)),
    ...release,
  ],
  "closed entry": [left(220), left(250), left(310), ...release],
  "one frame brush": [...open, left(220), ...release],
  "loss before close": [
    ...open,
    [],
    left(220),
    left(250),
    left(310),
    ...release,
  ],
  "loss before release": [...drag, [], ...release],
  "loss during release": [...drag, sample(350), [], ...release],
  "uncertain release": [
    ...drag,
    sample(350, 0.8, 220, "Left", 0.53),
    ...release,
  ],
  "ownership flip": [...drag, sample(350, 0.8, 220, "Right"), ...release],
  "foreshortened brush": [
    ...open,
    ...[220, 260, 310].map((x) => sample(x, 0.1, 220, "Left", 0.99, 0.09)),
    ...release,
  ],
  "static pair": [
    both(270, 700, 0.7),
    both(270, 700, 0.7),
    both(270, 700),
    both(270, 700),
    both(270, 700),
    ...finish,
  ],
  "lost partner": [...pair, [left(270, 0.8)], ...finish],
  crossing: [
    ...pair,
    both(380, 610),
    both(460, 510),
    both(540, 420),
    both(540, 420, 0.8),
    both(540, 420, 0.8),
  ],
  "stale reentry": [
    ...drag,
    [],
    [],
    [],
    [],
    [],
    [],
    [],
    [],
    [],
    [],
    left(220),
    left(280),
    left(350),
    ...release,
  ],
};
const positives = {
  ordinary: [...drag, ...release],
  fast: [...open, left(220), left(300), ...release],
  angled: [
    ...open,
    left(220),
    left(260, 0.08, 250),
    left(300, 0.08, 295),
    sample(300, 0.8, 295),
    sample(300, 0.8, 295),
    sample(300, 0.8, 295),
  ],
  stretch: [...pair, ...finish],
  reordered: [...pair.map((f, i) => (i % 2 ? [...f].reverse() : f)), ...finish],
  "either hand opens": [
    ...pair,
    ...[0, 1, 2].map(() => [left(270), right(700, 0.8)]),
  ],
};
for (const [name, frames] of Object.entries(negatives))
  test(name, () => assert.equal(run(frames).count, 0));
for (const [name, frames] of Object.entries(positives))
  test(name, () => {
    for (const step of [17, 33, 67, 100])
      assert.equal(run(frames, step).count, 1, name + " at " + step + "ms");
  });
test("rapid passes hit each of three strings once", () => {
  const events = [],
    h = new Instrument(1000, 600, (...e) => events.push(e));
  for (const y of [155, 200, 245])
    h.finish({ a: { x: 100, y }, b: { x: 700, y } });
  events.length = 0;
  const tracker = new Tracker();
  for (const [t, y] of [
    [0, 135],
    [33, 270],
  ])
    h.update(
      tracker.update(
        observation([sample(200, 0.75, y)]),
        t,
        cover(1000, 600, 1000, 600),
      ),
      t,
    );
  assert.equal(events.length, 3);
});
test("partial observation cancels the draft before release", () => {
  const tracker = new Tracker(),
    h = new Instrument(1000, 600, () => {});
  const frames = [...drag, sample(350), ...release];
  frames.forEach((f, i) => {
    const result = observation([f]);
    if (i === drag.length) result.landmarks[0].pop();
    h.update(
      tracker.update(result, i * 33, cover(1000, 600, 1000, 600)),
      i * 33,
    );
  });
  assert.equal(h.strings.length, 0);
});
test("ordinary release takes one more observation at camera rates", () => {
  for (const step of [17, 33, 67, 100])
    assert.equal(run(positives.ordinary, step).first, drag.length + 1);
});
