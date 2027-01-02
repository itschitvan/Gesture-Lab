import { clamp, type Rect } from "../geometry.ts";
import type { Point } from "../../../packages/gestures/index.ts";
export type XYZ = Point & { z: number };
export type Grip = { index: number; x: number; y: number };
export const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
export const limit = 8,
  minStrip = 22;
export function hit(
  rects: Rect[],
  p: Point,
  edge = false,
  pad = 23,
): Grip | undefined {
  // Nearest edge matters when the strip is narrower than two grip radii.
  for (let index = rects.length - 1; index >= 0; index--) {
    const r = rects[index]!,
      a = p.x - r.x,
      b = p.y - r.y;
    if (a < -pad || b < -pad || a > r.w + pad || b > r.h + pad) continue;
    const side = (offset: number, len: number) =>
      Math.min(offset, len - offset) > pad ? 0 : offset < len / 2 ? -1 : 1;
    const x = side(a, r.w),
      y = side(b, r.h);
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
  minimum = 68,
): Rect {
  function axis(
    a: number,
    len: number,
    sign: number,
    d: number,
    bound: number,
  ): [number, number] {
    const min = Math.min(minimum, bound, len);
    if (!sign) return [clamp(a + d, 0, bound - len), len];
    if (sign === 1) return [a, clamp(len + d, min, bound - a)];
    const start = clamp(a + d, 0, a + len - min);
    return [start, len + a - start];
  }
  const [x, width] = axis(r.x, r.w, grip.x, dx, w),
    [y, height] = axis(r.y, r.h, grip.y, dy, h);
  return { x, y, w: width, h: height };
}
export const palmSpan = (p: Point[]) =>
  Math.max(1, dist(p[5]!, p[17]!), dist(p[0]!, p[9]!));
export function pinch(p: Point[], closed: boolean) {
  return (
    p.length === 21 && dist(p[4]!, p[8]!) / palmSpan(p) < (closed ? 0.45 : 0.26)
  );
}
export function smooth(prev: XYZ[], next: XYZ[], dt: number, span = 120) {
  const a = 1 - Math.exp(-Math.max(1, dt) / 46);
  return next.map((p, i) => {
    const q = prev[i];
    if (!q || dt > 125) return p;
    // A fast moving joint should land on the current observation in this frame.
    const k = clamp(a + (dist(q, p) / Math.max(30, span) - 0.018) * 6, 0, 1);
    return {
      x: q.x + (p.x - q.x) * k,
      y: q.y + (p.y - q.y) * k,
      z: q.z + (p.z - q.z) * (0.6 * k + 0.4 * a),
    };
  });
}
type State =
  | "idle"
  | "hovering"
  | "creating"
  | "dragging"
  | "resizing"
  | "releasing"
  | "tracking lost"
  | "reacquiring"
  | "confirming";
type Command = "delete" | "clear";
type Lock = {
  owner: number;
  start: Point;
  r: Rect;
  hit: Grip;
  newRect?: boolean;
  last: Point;
};
type Intent = {
  owner: number;
  start: Point;
  time: number;
  hit?: Grip;
  command?: Command;
};
const inside = (r: Rect, p: Point) =>
  p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
export class Scanner {
  rects: Rect[] = [];
  selected = 0;
  grip?: Lock;
  hover = -1;
  state: State = "idle";
  cursor?: Point;
  progress = 0;
  command?: Command;
  closed = new Map<number, boolean>();
  width = 1;
  height = 1;
  private intent?: Intent;
  private lost?: { grip: Lock; time: number };
  private tick = 0;
  private drawing(a: Point, b: Point) {
    function axis(s: number, e: number, max: number) {
      const length = clamp(Math.abs(e - s), Math.min(minStrip, max), max);
      return [clamp(s > e ? s - length : s, 0, max - length), length] as const;
    }
    const [x, w] = axis(a.x, b.x, this.width),
      [y, h] = axis(a.y, b.y, this.height);
    return { x, y, w, h };
  }
  resize(w: number, h: number) {
    this.resetTracking();
    this.rects = this.rects.map((r) => {
      const rw = clamp((r.w * w) / this.width, Math.min(minStrip, w), w),
        rh = clamp((r.h * h) / this.height, Math.min(minStrip, h), h);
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
    this.clear();
    this.add();
  }
  clear() {
    this.release();
    this.rects = [];
    this.selected = 0;
  }
  add(kind: "box" | "row" | "column" = "box") {
    this.release();
    const n = this.rects.length;
    if (n >= limit) return;
    const thin = Math.max(minStrip, Math.min(this.width, this.height) * 0.095);
    const w = Math.min(
      this.width,
      kind === "column"
        ? thin
        : kind === "row"
          ? this.width * 0.64
          : Math.min(this.width * 0.87, this.height * (n ? 0.54 : 0.86)),
    );
    const h = Math.min(
      this.height,
      kind === "row"
        ? thin
        : kind === "column"
          ? this.height * 0.68
          : this.height * (n ? 0.29 : 0.62),
    );
    this.selected = n;
    this.rects.push({
      x:
        (this.width - w) *
        (kind === "column"
          ? 0.19 + (n % 5) * 0.15
          : kind === "row"
            ? 0.5
            : [0.5, 0.12, 0.88, 0.54][n % 4]!),
      y:
        (this.height - h) *
        (kind === "row"
          ? 0.22 + (n % 5) * 0.13
          : kind === "column"
            ? 0.48
            : [0.47, 0.22, 0.64, 0.39][n % 4]!),
      w,
      h,
    });
  }
  remove() {
    this.release();
    this.rects.splice(this.selected, 1);
    this.selected = Math.max(0, this.selected - 1);
  }
  resetTracking() {
    this.release();
    this.closed.clear();
    this.state = "idle";
    this.cursor = undefined;
  }
  release(cancel = false) {
    const g = this.grip ?? this.lost?.grip;
    if (g?.newRect && (cancel || dist(g.last, g.start) < 28)) {
      this.rects.splice(g.hit.index, 1);
      this.selected = Math.max(0, this.rects.length - 1);
    } else if (cancel && g) this.rects[g.hit.index] = g.r;
    this.grip = undefined;
    this.intent = undefined;
    this.lost = undefined;
    this.hover = -1;
    this.progress = 0;
    this.command = undefined;
    this.state = "releasing";
  }
  begin(owner: number, start: Point, g = hit(this.rects, start)) {
    this.release();
    const newRect = !g;
    if (!g) {
      if (this.rects.length >= limit) return false;
      g = { index: this.rects.length, x: 1, y: 1 };
      this.rects.push(this.drawing(start, start));
    }
    this.selected = g.index;
    this.grip = {
      owner,
      start,
      last: start,
      r: this.rects[g.index]!,
      hit: g,
      newRect,
    };
    this.state = newRect ? "creating" : g.x ? "resizing" : "dragging";
    return true;
  }
  move(p: Point) {
    const g = this.grip;
    if (!g) return;
    g.last = p;
    this.rects[g.hit.index] = g.newRect
      ? this.drawing(g.start, p)
      : adjust(
          g.r,
          g.hit,
          p.x - g.start.x,
          p.y - g.start.y,
          this.width,
          this.height,
          minStrip,
        );
  }
  track(
    hands: { id: number; p: XYZ[] }[],
    t = this.tick + 50,
    targets: Partial<Record<Command, Rect>> = {},
  ) {
    this.tick = t;
    if (this.grip?.owner === -1) return;
    this.hover = -1;
    this.cursor = undefined;
    const present = (id: number) => hands.some((a) => a.id === id);
    if (this.grip && !present(this.grip.owner)) {
      this.lost = { grip: this.grip, time: t };
      this.grip = undefined;
    }
    if (this.lost && t - this.lost.time > 180) this.release();
    if (this.intent && !present(this.intent.owner)) this.release();
    this.state = this.lost ? "tracking lost" : "idle";
    for (const id of this.closed.keys())
      if (!present(id)) this.closed.delete(id);
    for (const { id, p } of hands) {
      if (p.length !== 21) continue;
      const prev = this.closed.get(id),
        span = palmSpan(p);
      const mid = { x: (p[4]!.x + p[8]!.x) / 2, y: (p[4]!.y + p[8]!.y) / 2 };
      // A first observation in the hysteresis band is ambiguous.
      // Require a fully released hand to arm a new gesture.
      const closed = pinch(p, prev !== false || this.lost?.grip.owner === id);
      // A hand first detected closed is unarmed. Hysteresis only starts
      // after the first open observation or a recovered grip.
      if (prev !== undefined || !closed || this.lost?.grip.owner === id)
        this.closed.set(id, closed);
      const owner =
        this.grip?.owner ?? this.intent?.owner ?? this.lost?.grip.owner;
      if (owner !== undefined && id !== owner) continue;
      if (this.lost) {
        const g = this.lost.grip;
        if (!closed || dist(g.last, mid) > Math.max(span * 0.55, 38)) {
          this.release();
          continue;
        }
        this.grip = g;
        this.lost = undefined;
        this.state = "reacquiring";
        this.cursor = mid;
        continue;
      }
      if (this.grip) {
        this.cursor = mid;
        if (!closed) {
          this.release();
          continue;
        }
        this.state = this.grip.newRect
          ? "creating"
          : this.grip.hit.x
            ? "resizing"
            : "dragging";
        if (dist(mid, this.grip.last) > 2) this.move(mid);
        continue;
      }
      const target = hit(this.rects, mid, true, clamp(span * 0.17, 13, 27));
      const cmd = (["delete", "clear"] as const).find(
        (k) => targets[k] && inside(targets[k]!, mid),
      );
      const interior = this.rects.some((r) => inside(r, mid));
      // A fist can also bring the two tips together. Require a reaching index.
      const reach = dist(p[8]!, p[0]!) / span;
      const fist =
        reach < 1.18 &&
        [12, 16, 20].every((i) => dist(p[i]!, p[0]!) < span * 0.99);
      if ((fist || reach < 0.91) && this.intent) {
        this.release();
        continue;
      }
      const valid =
        !fist &&
        mid.x >= 0 &&
        mid.x < this.width &&
        mid.y >= 0 &&
        mid.y < this.height &&
        reach > 0.91 &&
        (cmd || target || (!interior && this.rects.length < limit));
      if (
        valid &&
        (target || cmd || closed || dist(p[4]!, p[8]!) < span * 0.68)
      ) {
        this.cursor = mid;
        this.hover = target?.index ?? -1;
        this.state = "hovering";
        this.command = cmd;
      }
      if (!closed) {
        if (this.intent) this.release();
        continue;
      }
      if (valid && prev === false && !this.intent) {
        this.intent = {
          owner: id,
          start: mid,
          time: t,
          hit: target,
          command: cmd,
        };
      }
      const pending = this.intent;
      if (!pending) continue;
      this.state = "confirming";
      this.cursor = mid;
      if (pending.command) {
        if (cmd !== pending.command) {
          this.release();
          continue;
        }
        this.progress = clamp(
          (t - pending.time) / (cmd === "clear" ? 950 : 650),
          0,
          1,
        );
        if (this.progress === 1) {
          if (cmd === "delete") this.remove();
          else this.clear();
        }
      } else if (
        t - pending.time >= 45 &&
        (pending.hit || dist(pending.start, mid) >= Math.max(28, span * 0.25))
      ) {
        if (this.begin(id, pending.start, pending.hit)) this.move(mid);
      }
    }
    if (!this.cursor) this.command = undefined;
  }
}
