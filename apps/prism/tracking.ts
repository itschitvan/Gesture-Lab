import { mix, clamp, type Point, type Quad } from "./geometry.ts";
import { project, type Size } from "../../packages/gestures/index.ts";
export type Detection = {
  points: readonly Point[];
  side: string;
  score: number;
};
const zero = { x: 0, y: 0 };
const alpha = (dt: number, hz: number) =>
  1 / (1 + 1000 / (2 * Math.PI * dt * hz));
const length = (a: Point, b: Point, aspect: number) =>
  Math.hypot(aspect * (a.x - b.x), a.y - b.y);
// One Euro with one XY cutoff per landmark. An innovation term lets a
// reversal increase responsiveness even when the derivative crosses zero.
export class OneEuro {
  raw: Point;
  value: Point;
  speed: Point = zero;
  constructor(point: Point) {
    this.raw = this.value = point;
  }
  next(raw: Point, dt: number, aspect = 1) {
    if (dt <= 0 || dt > 145) {
      this.speed = zero;
      return (this.raw = this.value = raw);
    }
    const instant = {
      x: ((raw.x - this.raw.x) * 1000) / dt,
      y: ((raw.y - this.raw.y) * 1000) / dt,
    };
    this.speed = mix(this.speed, instant, alpha(dt, 2.4));
    this.raw = raw;
    const velocity = length(zero, this.speed, aspect),
      delta = length(this.value, raw, aspect);
    const hz =
      1.28 +
      32 * Math.max(0, velocity - 0.026) +
      400 * Math.max(0, delta - 0.01);
    return (this.value = mix(this.value, raw, alpha(dt, hz)));
  }
}
export function filter(previous: Point, raw: Point, dt: number) {
  return new OneEuro(previous).next(raw, dt);
}
export function pinch(gap: number, palm: number, closed: boolean) {
  if (!Number.isFinite(gap) || !Number.isFinite(palm) || palm < 0.015)
    return { closed: false, gap: 0.5 };
  const value = gap / palm;
  return { closed: value < (closed ? 0.29 : 0.18), gap: clamp(value / 1.5) };
}
type Hand = Detection & {
  time: number;
  filters: OneEuro[];
  filtered: Point[];
  thumb: Point;
  index: Point;
  velocity: Point;
  closed: boolean;
  gap: number;
  palm: number;
  motion: number;
  reentry: number;
};
const valid = (d: Detection) =>
  d.points.length === 21 &&
  d.points.every(
    (p) => p && Math.abs(p.x - 0.5) <= 0.85 && Math.abs(p.y - 0.5) <= 0.85,
  ) &&
  Math.abs(d.points[9]!.x - 0.5) < 0.62 &&
  Math.abs(d.points[9]!.y - 0.5) < 0.62;
function cost(h: Hand | null, d: Detection, t: number, aspect: number) {
  if (!h) return 0.55;
  const dt = Math.min(85, t - h.time);
  let cost = 0;
  for (const i of [0, 5, 9, 17]) {
    const p = h.points[i]!;
    cost +=
      length(
        { x: p.x + h.velocity.x * dt, y: p.y + h.velocity.y * dt },
        d.points[i]!,
        aspect,
      ) * 0.25;
  }
  // Label confidence is separate from hand presence.
  if (d.side !== h.side)
    cost += 0.14 * clamp((Math.min(h.score, d.score) - 0.56) / 0.4);
  return cost;
}
function update(
  h: Hand | null,
  d: Detection,
  t: number,
  aspect: number,
  previous: number,
) {
  const dt = h ? t - h.time : Infinity;
  const before = h?.points[9],
    now = d.points[9]!;
  const velocity =
    before && dt > 0 && dt <= 125
      ? mix(
          h!.velocity,
          { x: (now.x - before.x) / dt, y: (now.y - before.y) / dt },
          0.68,
        )
      : zero;
  const filters = h?.filters ?? d.points.map((p) => new OneEuro(p));
  const filtered = h?.filtered ?? new Array<Point>(21);
  for (let i = 0; i < 21; i++)
    filtered[i] = filters[i]!.next(d.points[i]!, dt, aspect);
  const thumb = filtered[4]!,
    index = filtered[8]!;
  const palm = Math.max(
    length(filtered[5]!, filtered[17]!, aspect),
    0.7 * length(filtered[0]!, filtered[9]!, aspect),
  );
  const state = pinch(length(thumb, index, aspect), palm, !!h?.closed);
  const motion = clamp(
    (length(filters[4]!.speed, zero, aspect) +
      length(filters[8]!.speed, zero, aspect)) *
      0.22,
  );
  const reentry =
    h && h.time < previous && dt > 110 ? t : (h?.reentry ?? -Infinity);
  return {
    ...d,
    filters,
    filtered,
    thumb,
    index,
    time: t,
    velocity,
    palm,
    motion,
    reentry,
    ...state,
  };
}
const retain = 195;
export class Hands {
  slots: [Hand | null, Hand | null] = [null, null];
  private pending: [Point | null, Point | null] = [null, null];
  detected = 0;
  last = -Infinity;
  feed(input: Detection[], time: number, aspect = 1) {
    if (
      !Number.isFinite(time) ||
      time <= this.last ||
      !Number.isFinite(aspect) ||
      aspect <= 0
    )
      return;
    const previous = this.last;
    this.last = time;
    const data = input.filter(valid).slice(0, 2);
    this.detected = data.length;
    for (const i of [0, 1] as const) {
      const h = this.slots[i];
      if (h && time - h.time > 550) {
        this.slots[i] = null;
        this.pending[i] = null;
      }
    }
    const [l, r] = this.slots,
      [a, b] = data;
    const accept = (i: 0 | 1, d: Detection) => {
      const h = this.slots[i],
        p = d.points[9]!,
        pending = this.pending[i];
      // Delay implausible single-frame jumps until confirmed.
      if (
        h &&
        time - h.time < 95 &&
        length(h.points[9]!, p, aspect) > Math.max(0.36, h.palm * 2.6) &&
        (!pending || length(pending, p, aspect) > 0.2)
      ) {
        this.pending[i] = p;
        return;
      }
      this.pending[i] = null;
      this.slots[i] = update(h, d, time, aspect, previous);
    };
    if (a && b) {
      const reverse =
        !l && !r
          ? a.points[9]!.x < b.points[9]!.x
          : cost(l, a, time, aspect) + cost(r, b, time, aspect) >
            cost(l, b, time, aspect) + cost(r, a, time, aspect);
      accept(0, reverse ? b : a);
      accept(1, reverse ? a : b);
    } else if (a) {
      const left =
        !l && !r
          ? a.points[9]!.x >= 0.5
          : cost(l, a, time, aspect) <= cost(r, a, time, aspect);
      accept(left ? 0 : 1, a);
    }
  }
  frame(time: number, source: Size, view: Size) {
    const map = (p: Point) => {
      const v = project(p, source, view);
      return { x: v.x / view.width, y: v.y / view.height };
    };
    const live = this.slots.map((h) =>
      h && time - h.time < retain ? h : null,
    );
    const [l, r] = live;
    const dots = live.flatMap((h) => (h ? [map(h.thumb), map(h.index)] : []));
    // Hysteresis controls the material. Never weld two independent tips.
    const quad: Quad | null =
      l && r ? [dots[0]!, dots[1]!, dots[3]!, dots[2]!] : null;
    const age = time - Math.min(l?.time ?? -Infinity, r?.time ?? -Infinity);
    const fade =
      l && r
        ? clamp((retain - age) / 90) *
          clamp(0.35 + (time - Math.max(l.reentry, r.reentry)) / 70)
        : 0;
    const state = quad
      ? age > 0
        ? "hold"
        : "paired"
      : dots.length
        ? "single"
        : "searching";
    return { live, map, dots, quad, fade, state };
  }
}

// A hand can frame a corner, close that corner, or release the lens.
// Use distances in the camera plane, before mirroring and cover cropping.
// No fixed up direction, left/right label, or calibration pose is required.
function pose(hand: Detection, aspect: number, active: boolean) {
  const p = hand.points;
  const d = (i: number, j: number) => length(p[i]!, p[j]!, aspect);
  const palm = Math.max(d(5, 17), 0.7 * d(0, 9));
  // The detector has already applied its presence threshold. Reject
  // uncertain labels too, but never use the label as a presence score.
  if (!(hand.score >= 0.6 && hand.score <= 1) || palm < 0.045) return null;
  for (const i of [4, 8]) {
    const { x, y } = p[i]!;
    if (x < 0 || x > 1 || y < 0 || y > 1) return null;
  }
  const reach = (tip: number) =>
    d(tip, tip - 3) /
    (d(tip, tip - 1) + d(tip - 1, tip - 2) + d(tip - 2, tip - 3));
  // An extended spare digit (including an open palm or peace sign)
  // means release. A folded fingertip can still point toward the camera.
  for (const tip of [12, 16, 20]) {
    if (
      !Number.isFinite(reach(tip)) ||
      (reach(tip) > 0.86 && d(0, tip) > 1.06 * d(0, tip - 2))
    )
      return null;
  }
  const index = d(5, 8) / palm;
  // A tilted thumb foreshortens. Use a smaller release threshold
  // than the entry threshold so rotation does not flicker at the boundary.
  const thumb = d(5, 4) / palm;
  const gap = d(4, 8) / palm;
  if (!(
    index > 0.48 &&
    index < 2.25 &&
    thumb > (active ? 0.39 : 0.45) &&
    thumb < 2.2 &&
    d(2, 4) > 0.34 * palm &&
    d(2, 4) < 1.65 * palm &&
    reach(8) > 0.64
  ))
    return null;
  if (gap < 0.46) return "pinch";
  if (reach(8) < 0.84 || index < 0.65 || thumb < (active ? 0.4 : 0.48))
    return null;
  return "frame";
}

const fadeMs = 100;
const continuityMs = 500;

// Hands is the low-level correspondence/filter tracker. Only complete,
// simultaneous observations with gesture intent may enter the live lens.
export class LiveLens {
  private tracker = new Hands();
  private last = -Infinity;
  private active = false;
  private lost = false;
  private aspect = 0;
  detected = 0;

  get fading() {
    return this.lost && this.active;
  }
  private clear() {
    this.tracker = new Hands();
    this.active = this.lost = false;
  }
  feed(input: Detection[], time: number, aspect = 1) {
    if (!Number.isFinite(time) || time <= this.last) return;
    this.last = time;
    this.detected = input.filter(valid).length;
    if (this.aspect !== aspect || time - this.tracker.last > continuityMs)
      this.clear();
    this.aspect = aspect;
    if (
      !Number.isFinite(aspect) ||
      aspect <= 0 ||
      this.detected !== input.length ||
      input.length > 2
    )
      return this.clear();
    const poses = input.map((hand) => pose(hand, aspect, this.active));
    if (poses.includes(null)) return this.clear();
    if (input.length < 2) {
      // Never update one corner of a lost pair, or refresh its timestamp.
      this.lost = true;
      return;
    }
    if (this.lost) this.clear();
    // Allow a triangle straight away. Two closed pinches can finish a
    // gesture, but cannot summon a sheet from idle.
    if (!this.active && !poses.includes("frame")) return this.clear();
    const [a, b] = input;
    if (
      length(a!.points[0]!, b!.points[0]!, aspect) < 0.025 &&
      length(a!.points[9]!, b!.points[9]!, aspect) < 0.025
    )
      return this.clear();
    const previous = this.tracker.slots.slice();
    this.tracker.feed(input, time, aspect);
    for (const [i, current] of this.tracker.slots.entries()) {
      if (!current || current.time !== time) return this.clear();
      const old = previous[i];
      if (!old) continue;
      // Reject a single teleport, including tip-only glitches with a
      // stationary wrist. Re-arm from fresh samples after discontinuity.
      const limit =
        Math.max(old.palm, current.palm) *
        Math.min(3.2, 1.35 + (time - old.time) * 0.014);
      const from = old.points[9]!,
        to = current.points[9]!;
      if (
        length(from, to, aspect) > limit ||
        [4, 8].some((j) => {
          const tip = old.points[j]!;
          const translated = {
            x: tip.x + to.x - from.x,
            y: tip.y + to.y - from.y,
          };
          return length(translated, current.points[j]!, aspect) > limit;
        })
      )
        return this.clear();
    }
    this.active = previous.every(Boolean);
  }

  frame(time: number, source: Size, view: Size) {
    const sample = this.tracker.frame(this.tracker.last, source, view);
    const age = time - this.tracker.last;
    const fade = clamp(1 - age / fadeMs);
    const visible = (p: Point) => p.x >= 0 && p.y >= 0 && p.x <= 1 && p.y <= 1;
    if (
      !this.active ||
      !(age >= 0 && fade > 0) ||
      !sample.quad?.every(visible) ||
      !sample.live.every(
        (h) => h && [4, 8].every((i) => visible(sample.map(h.points[i]!))),
      )
    ) {
      return {
        ...sample,
        live: [null, null],
        dots: [],
        quad: null,
        fade: 0,
        state: this.detected === 2 ? "waiting" : "searching",
      };
    }
    return { ...sample, fade, state: age > 0 ? "fading" : "paired" };
  }
}
