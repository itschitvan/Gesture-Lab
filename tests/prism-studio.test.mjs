import { test } from "node:test";
import assert from "node:assert/strict";
import { Hands, filter } from "../apps/prism/tracking.ts";
import { surface, dist } from "../apps/prism/geometry.ts";
const pt = (x, y) => ({ x, y }),
  size = { width: 640, height: 480 };
const [a, b, c, d] = [pt(0, 1), pt(0, 0), pt(1, 0), pt(1, 1)];
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-7, a + " ≠ " + b);
function hand(x, side) {
  const points = Array.from({ length: 21 }, () => pt(x, 0.5));
  points[4] = pt(x, 0.65);
  points[8] = pt(x, 0.35);
  return { points, side, score: 0.95 };
}
test("stable convex diagonal and both winding orders", () => {
  for (const points of [
    [a, b, c, d],
    [d, c, b, a],
  ]) {
    const m = surface(points);
    assert.equal(m.kind, "quad");
    near(m.area, 1);
    assert.equal(m.vertices.length, 6);
  }
});
test("concave corners choose the interior diagonal", () => {
  const p = [a, b, c, pt(0.25, 0.4)];
  for (let i = 0; i < 4; i++) {
    const m = surface(p);
    assert.equal(m.kind, "concave");
    near(m.area, 0.325);
    p.push(p.shift());
  }
});
test("both bow ties split exactly at the edge intersection", () => {
  for (const p of [
    [a, c, b, d],
    [a, b, d, c],
  ]) {
    const m = surface(p);
    assert.equal(m.kind, "split");
    near(m.area, 0.5);
    near(m.vertices[0].x, 0.5);
    near(m.vertices[0].y, 0.5);
  }
});
test("one pinch makes a triangle, two produce only the outline", () => {
  assert.equal(surface([a, a, c, d]).kind, "triangle");
  assert.equal(surface([b, b, d, d]).vertices.length, 0);
  assert.equal(surface([a, b, pt(0.000001, 0), pt(0.000001, 1)]).kind, "line");
});
test("missing and invalid anchors are neutral", () => {
  for (const bad of [undefined, pt(NaN, 0), pt(Infinity, 1), pt(88, 0.2)])
    assert.equal(surface([a, b, bad, d]).kind, "none");
  assert.equal(surface([a, b, c]).area, 0);
});
test("randomized mask agrees with even-odd polygon membership", () => {
  let seed = 13;
  function r() {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed / 2 ** 32;
  }
  function inside(v, p) {
    let odd = false;
    v.forEach((a, j) => {
      const b = v[(j + 1) % v.length];
      if (
        a.y > p.y !== b.y > p.y &&
        p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x
      )
        odd = !odd;
    });
    return odd;
  }
  for (let i = 0; i < 2000; i++) {
    const q = Array.from({ length: 4 }, () => pt(r(), r()));
    const m = surface(q);
    if (m.kind === "line") continue;
    assert.ok(m.area <= 1 && m.area > 0);
    for (let k = 0; k < 8; k++) {
      const p = pt(r(), r());
      assert.equal(
        inside(q, p),
        inside(m.vertices.slice(0, 3), p) || inside(m.vertices.slice(3), p),
      );
    }
  }
});
test("mirror, crop and resize keep all four tips registered", () => {
  const h = new Hands();
  h.feed([hand(0.25, "L"), hand(0.75, "R")], 1);
  const f = h.frame(1, size, size);
  near(f.quad[0].x, 0.25);
  near(f.quad[1].y, 0.35);
  near(f.quad[2].x, 0.75);
  near(h.frame(1, size, { width: 480, height: 480 }).quad[0].x, 1 / 6);
});
test("reversed detector output and crossing preserve identity", () => {
  const h = new Hands();
  for (let i = 0; i <= 10; i++) {
    const a = hand(0.8 - 0.06 * i, "R"),
      b = hand(0.2 + 0.06 * i, "L");
    h.feed(i % 2 ? [a, b] : [b, a], i * 32);
    assert.equal(h.slots[0].side, "R");
  }
});
test("one hand, bad tip, short hold, stale expiry, reacquisition", () => {
  const h = new Hands();
  const l = hand(0.8, "L"),
    r = hand(0.2, "R");
  h.feed([l], 0);
  assert.equal(h.frame(1, size, size).quad, null);
  h.feed([l, r], 30);
  assert.equal(h.frame(31, size, size).fade, 1);
  const bad = hand(0.21, "R");
  bad.points[8] = pt(-1, 0);
  h.feed([l, bad], 150);
  assert.equal(h.detected, 1);
  assert.ok(h.frame(150, size, size).fade < 1);
  assert.equal(h.frame(231, size, size).quad, null);
  h.feed([], 300);
  assert.equal(h.frame(301, size, size).dots.length, 2);
  assert.equal(h.frame(346, size, size).dots.length, 0);
  h.feed([l, r], 420);
  assert.equal(h.frame(420, size, size).quad.length, 4);
});
test("adaptive smoothing attenuates jitter and follows fast movement", () => {
  const p = pt(0.5, 0.5),
    q = pt(0.503, 0.5),
    r = pt(0.65, 0.5);
  assert.ok(dist(filter(p, q, 33), p) < 0.002);
  assert.ok(dist(filter(p, r, 33), r) < 0.015);
  assert.deepEqual(filter(p, r, 200), r);
});
import { pinch } from "../apps/prism/tracking.ts";
test("pinch scales with palm and guards zero or invalid widths", () => {
  assert.deepEqual(pinch(0.02, 0.1, false), pinch(0.04, 0.2, false));
  assert.equal(pinch(0.016, 0.1, false).closed, true);
  assert.equal(pinch(0.022, 0.1, true).closed, true);
  assert.equal(pinch(0.022, 0.1, false).closed, false);
  assert.equal(pinch(0.035, 0.1, true).closed, false);
  assert.equal(pinch(0, 0, false).closed, false);
  assert.equal(pinch(0, NaN, false).gap, 0.5);
});
test("pinch preserves both physical anchors until exact overlap", () => {
  const h = new Hands(),
    l = hand(0.8, "L"),
    r = hand(0.2, "R");
  l.points[5] = pt(0.75, 0.5);
  l.points[17] = pt(0.85, 0.5);
  l.points[4] = pt(0.8, 0.36);
  h.feed([l, r], 10, 4 / 3);
  const frame = h.frame(11, size, size);
  assert.equal(frame.live[0].closed, true);
  near(frame.quad[0].y, 0.36);
  near(frame.quad[1].y, 0.35);
  l.points[4] = l.points[8];
  h.feed([l, r], 210, 4 / 3);
  assert.equal(surface(h.frame(211, size, size).quad).kind, "triangle");
});
import { OneEuro } from "../apps/prism/tracking.ts";
import { material } from "../apps/prism/material.ts";
test("a partial crop is usable, stale packets and implausible jumps are not", () => {
  const h = new Hands(),
    a = hand(0.8, "R"),
    b = hand(0.2, "L");
  a.points[8] = pt(1.02, 0.1);
  h.feed([a, b], 10);
  const first = h.frame(10, size, size);
  assert.equal(first.state, "paired");
  near(first.quad[1].x, -0.02);
  h.feed([], 9);
  assert.equal(h.detected, 2);
  h.feed([hand(0.35, "R"), b], 43);
  assert.equal(h.frame(43, size, size).state, "hold");
  h.feed([a, b], 76);
  assert.equal(h.frame(76, size, size).state, "paired");
  h.feed([b], 115);
  assert.equal(h.frame(115, size, size).fade, 1);
  assert.equal(h.frame(290, size, size).quad, null);
  h.feed([a, b], 300);
  assert.ok(h.frame(300, size, size).fade < 1);
  assert.equal(h.frame(380, size, size).fade, 1);
});
test("stationary One Euro jitter attenuation and quick reversal at 30 and 60 Hz", () => {
  for (const hz of [30, 60]) {
    const f = new OneEuro(pt(0.5, 0.5));
    let sum = 0;
    for (let i = 0; i < 600; i++) {
      const q = f.next(pt(0.5 + 0.002 * (-1) ** i, 0.5), 1000 / hz, 16 / 9);
      sum += (q.x - 0.5) ** 2;
    }
    assert.ok(Math.sqrt(sum / 600) < 0.001);
    for (const x of [0.65, 0.5, 0.35, 0.5]) {
      const p = f.next(pt(x, 0.5), 1000 / hz, 16 / 9);
      assert.ok(Math.abs(p.x - x) < 0.012);
    }
  }
});
test("reordered detection, noisy labels, corner identity and aspect-correct projection over 10,000 frames", () => {
  const h = new Hands(),
    sources = [
      size,
      { width: 1920, height: 1080 },
      { width: 720, height: 1280 },
    ];
  for (let i = 0; i < 10000; i++) {
    const s = sources[Math.floor(i / 500) % 3],
      v = sources[Math.floor(i / 250) % 3];
    const t = (i * 1000) / 30,
      x = 0.77 + 0.1 * Math.sin(i * 0.014);
    const a = hand(x, "R"),
      b = hand(1 - x, "L");
    if (i % 8 === 0) {
      a.side = "L";
      a.score = 0.51;
    }
    a.points[4] = pt(
      x + 0.08 * Math.sin(i * 0.26),
      0.49 + 0.15 * Math.cos(i * 0.26),
    );
    b.points[8] = pt(1 - x, 0.4 + 0.3 * Math.cos(i * 0.032));
    h.feed(i % 2 ? [a, b] : [b, a], t, s.width / s.height);
    const f = h.frame(t, s, v);
    assert.equal(f.state, "paired");
    assert.equal(f.live[0].filtered.length, 21);
    assert.ok(f.live[0].points[9].x > 0.5);
    const scale = Math.max(v.width / s.width, v.height / s.height);
    for (const [k, j] of [
      [0, 4],
      [1, 8],
      [2, 8],
      [3, 4],
    ]) {
      const raw = f.live[k < 2 ? 0 : 1].filtered[j],
        p = f.quad[k];
      near(0.5 - ((p.x - 0.5) * v.width) / (s.width * scale), raw.x);
      near(0.5 + ((p.y - 0.5) * v.height) / (s.height * scale), raw.y);
    }
    assert.ok(Number.isFinite(surface(f.quad).area));
    assert.ok(
      Object.values(material(f.quad, f, v.width, v.height)).every(
        Number.isFinite,
      ),
    );
  }
});
test("slow sensors do not trigger a permanent reacquisition fade", () => {
  const h = new Hands();
  for (const time of [10, 180, 365, 560]) {
    h.feed([hand(0.7, "A"), hand(0.3, "B")], time);
    assert.equal(h.frame(time, size, size).fade, 1);
  }
});
