import { clamp, type Rect } from "../geometry.ts";
import type { Point } from "../../../packages/gestures/index.ts";
export type XYZ = Point & { z: number };
export type Grip = { index: number; x: number; y: number };
export type Palm = { p: XYZ[]; id: number; seen: number; born: number };
export const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
export function hit(
  rects: Rect[],
  p: Point,
  edge = false,
  pad = 23,
): Grip | undefined {
  for (let index = rects.length - 1; index >= 0; index--) {
    const r = rects[index]!,
      a = p.x - r.x,
      b = p.y - r.y;
    if (a < -pad || b < -pad || a > r.w + pad || b > r.h + pad) continue;
    const x = a < pad ? -1 : a > r.w - pad ? 1 : 0,
      y = b < pad ? -1 : b > r.h - pad ? 1 : 0;
    if (x && y) return { index, x, y };
    if (!edge || x || y) return { index, x: 0, y: 0 };
  }
}
export function adjust(
  r: Rect,
  grip: Grip,
  dx: number,
  dy: number,
  w: number,
  h: number,
): Rect {
  function axis(
    a: number,
    len: number,
    sign: number,
    d: number,
    limit: number,
  ): [number, number] {
    const min = Math.min(68, limit);
    if (sign === 0) return [clamp(a + d, 0, limit - len), len];
    if (sign === 1) return [a, clamp(len + d, min, limit - a)];
    const start = clamp(a + d, 0, a + len - min);
    return [start, len + a - start];
  }
  const [x, width] = axis(r.x, r.w, grip.x, dx, w),
    [y, height] = axis(r.y, r.h, grip.y, dy, h);
  return { x, y, w: width, h: height };
}
export function pinch(p: Point[], closed: boolean) {
  return (
    p.length === 21 &&
    dist(p[4]!, p[8]!) / Math.max(1, dist(p[5]!, p[17]!), dist(p[0]!, p[9]!)) <
      (closed ? 0.43 : 0.25)
  );
}
export function smooth(prev: XYZ[], next: XYZ[], dt: number) {
  const a = 1 - Math.exp(-dt / 40);
  return next.map((p, i) => {
    const q = prev[i];
    if (!q || dt > 150) return p;
    const k = clamp(a + dist(q, p) * 0.009, 0, 1);
    return {
      x: q.x + (p.x - q.x) * k,
      y: q.y + (p.y - q.y) * k,
      z: q.z + (p.z - q.z) * k,
    };
  });
}
export class Scanner {
  rects: Rect[] = [];
  selected = 0;
  grip?: { owner: number; start: Point; r: Rect; hit: Grip };
  hover = -1;
  closed = new Map<number, boolean>();
  width = 1;
  height = 1;
  resize(w: number, h: number) {
    this.release();
    this.closed.clear();
    this.rects = this.rects.map((r) => {
      const rw = clamp((r.w * w) / this.width, 68, w),
        rh = clamp((r.h * h) / this.height, 68, h);
      return {
        x: clamp((r.x * w) / this.width, 0, w - rw),
        y: clamp((r.y * h) / this.height, 0, h - rh),
        w: rw,
        h: rh,
      };
    });
    this.width = w;
    this.height = h;
  }
  reset() {
    this.rects = [];
    this.add();
  }
  add() {
    this.release();
    const n = this.rects.length;
    if (n >= 4) return;
    const w = Math.min(this.width * 0.87, this.height * (n ? 0.55 : 0.86)),
      h = this.height * (n ? 0.25 : 0.62);
    this.selected = n;
    this.rects.push({
      x: (this.width - w) * [0.5, 0.12, 0.88, 0.5][n]!,
      y: (this.height - h) * [0.47, 0.2, 0.64, 0.36][n]!,
      w,
      h,
    });
  }
  remove() {
    this.release();
    this.rects.splice(this.selected, 1);
    this.selected = Math.max(0, this.selected - 1);
  }
  release(cancel = false) {
    if (cancel && this.grip) this.rects[this.selected] = this.grip.r;
    this.grip = undefined;
    this.hover = -1;
  }
  begin(owner: number, start: Point, g = hit(this.rects, start)) {
    if (!g) return false;
    this.selected = g.index;
    this.grip = { owner, start, r: this.rects[this.selected]!, hit: g };
    return true;
  }
  move(p: Point) {
    const g = this.grip;
    if (g)
      this.rects[this.selected] = adjust(
        g.r,
        g.hit,
        p.x - g.start.x,
        p.y - g.start.y,
        this.width,
        this.height,
      );
  }
  track(hands: Pick<Palm, "id" | "p">[]) {
    this.hover = -1;
    for (const id of this.closed.keys())
      if (!hands.some((h) => h.id === id)) {
        this.closed.delete(id);
        if (this.grip?.owner === id) this.release();
      }
    for (const { id, p } of hands) {
      const prev = this.closed.get(id),
        closed = pinch(p, !!prev);
      this.closed.set(id, closed);
      const mid = { x: (p[4]!.x + p[8]!.x) / 2, y: (p[4]!.y + p[8]!.y) / 2 };
      const target = hit(
        this.rects,
        mid,
        true,
        clamp(dist(p[0]!, p[9]!) * 0.25, 22, 32),
      );
      if (!this.grip && target) {
        this.hover = target.index;
        if (closed && prev === false) this.begin(id, mid, target);
      }
      if (this.grip?.owner === id) {
        if (closed) this.move(mid);
        else this.release();
      }
    }
  }
}
