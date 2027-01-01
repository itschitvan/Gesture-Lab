import { dist, mix, clamp, type Point, type Quad } from "./geometry.ts";
import { project, type Size } from "../../packages/gestures/index.ts";

export type Detection = {
  points: readonly Point[];
  side: string;
  score: number;
};
type Hand = Detection & {
  time: number;
  thumb: Point;
  index: Point;
  velocity: Point;
  closed: boolean;
  gap: number;
};
const valid = (p: Point | undefined) =>
  !!p && p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1;
export function filter(previous: Point, raw: Point, dt: number) {
  if (dt <= 0 || dt > 145 || dist(previous, raw) > 0.28) return raw;
  const speed = (dist(previous, raw) / dt) * 1000;
  const tau = 12 + 58 / (1 + Math.pow(speed / 0.62, 2));
  return mix(previous, raw, 1 - Math.exp(-dt / tau));
}
function cost(old: Hand | null, d: Detection, time: number) {
  if (!old) return 0.36;
  const p = old.points[9]!,
    t = Math.min(70, time - old.time);
  const prediction = {
    x: p.x + old.velocity.x * t,
    y: p.y + old.velocity.y * t,
  };
  return (
    dist(prediction, d.points[9]!) +
    (old.side !== d.side && d.score > 0.8 && old.score > 0.8 ? 0.1 : 0)
  );
}
export function pinch(gap: number, palm: number, closed: boolean) {
  if (!Number.isFinite(gap) || !Number.isFinite(palm) || palm < 0.015)
    return { closed: false, gap: 0.5 };
  const value = gap / palm;
  return { closed: value < (closed ? 0.29 : 0.18), gap: clamp(value / 1.5) };
}
function update(
  old: Hand | null,
  d: Detection,
  time: number,
  aspect: number,
): Hand {
  const dt = old ? time - old.time : Infinity;
  const point = (i: number, last?: Point) =>
    last ? filter(last, d.points[i]!, dt) : d.points[i]!;
  const now = d.points[9]!,
    before = old?.points[9];
  const velocity =
    before && dt > 0 && dt < 125
      ? mix(
          old!.velocity,
          { x: (now.x - before.x) / dt, y: (now.y - before.y) / dt },
          0.65,
        )
      : { x: 0, y: 0 };
  const thumb = point(4, old?.thumb),
    index = point(8, old?.index);
  const length = (a: Point, b: Point) =>
    Math.hypot(aspect * (a.x - b.x), a.y - b.y);
  const state = pinch(
    length(thumb, index),
    length(d.points[5]!, d.points[17]!),
    !!old?.closed,
  );
  return { ...d, time, thumb, index, velocity, ...state };
}
export class Hands {
  slots: [Hand | null, Hand | null] = [null, null];
  detected = 0;
  feed(input: Detection[], time: number, aspect = 1) {
    const data = input
      .filter((d) => [0, 4, 5, 8, 9, 17].every((i) => valid(d.points[i])))
      .slice(0, 2);
    this.detected = data.length;
    let [l, r] = this.slots;
    if (l && time - l.time > 235) l = null;
    if (r && time - r.time > 235) r = null;
    const [a, b] = data;
    if (a && b) {
      const reverse =
        !l && !r
          ? a.points[9]!.x < b.points[9]!.x
          : cost(l, a, time) + cost(r, b, time) >
            cost(l, b, time) + cost(r, a, time);
      l = update(l, reverse ? b : a, time, aspect);
      r = update(r, reverse ? a : b, time, aspect);
    } else if (a) {
      if (
        !l && !r ? a.points[9]!.x >= 0.5 : cost(l, a, time) <= cost(r, a, time)
      )
        l = update(l, a, time, aspect);
      else r = update(r, a, time, aspect);
    }
    this.slots = [l, r];
  }
  frame(time: number, source: Size, view: Size) {
    const map = (p: Point) => {
      const v = project(p, source, view);
      return { x: v.x / view.width, y: v.y / view.height };
    };
    const live = this.slots.map((h) => (h && time - h.time < 195 ? h : null));
    const [l, r] = live;
    const dots = live.flatMap((h) => (h ? [map(h.thumb), map(h.index)] : []));
    const tip = (h: Hand, p: Point) =>
      map(h.closed ? mix(h.thumb, h.index, 0.5) : p);
    const quad: Quad | null =
      l && r
        ? [tip(l, l.thumb), tip(l, l.index), tip(r, r.index), tip(r, r.thumb)]
        : null;
    const fade =
      l && r ? clamp((195 - (time - Math.min(l.time, r.time))) / 105) : 0;
    return { live, map, dots, quad, fade };
  }
}
