import { clamp, type Point } from "./geometry.ts";
import type { Hands } from "./tracking.ts";
export type Sample = ReturnType<Hands["frame"]>;
export function material(
  points: readonly Point[],
  sample: Sample | null,
  w: number,
  h: number,
  trim = 0,
) {
  const [a, b, c, d] = points;
  let strength = 0,
    angle = 0,
    span = 0,
    motion = 0,
    depth = 0;
  if (a && b && c && d) {
    const length = (p: Point, q: Point) =>
      Math.hypot((p.x - q.x) * w, (p.y - q.y) * h);
    strength = (length(a, b) + length(c, d)) / (Math.min(w, h) * 0.78);
    const dx = (d.x + c.x - b.x - a.x) * w,
      dy = (d.y + c.y - b.y - a.y) * h;
    span = clamp(Math.hypot(dx, dy) / (2 * w));
    angle = Math.atan2(dy, dx);
    const l = sample?.live[0],
      r = sample?.live[1];
    if (l && r) {
      strength = (l.gap + r.gap) * 0.5;
      if (l.closed || r.closed) strength *= 0.85;
      motion = Math.max(l.motion, r.motion);
      // Palm size is a perspective cue, not a metric depth measurement.
      depth = (l.palm - r.palm) / Math.max(0.04, l.palm + r.palm);
    }
  }
  return { angle, span, motion, depth, strength: clamp(strength + trim) };
}
