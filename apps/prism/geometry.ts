import type { Point } from "../../packages/gestures/index.ts";
export type { Point };
export type Quad = [Point, Point, Point, Point];
type Vertex = Point & { u: number; v: number };
export const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
export const mix = (a: Point, b: Point, t: number) => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
});
export const clamp = (x: number) => Math.max(0, Math.min(x, 1));
const cross = (a: Point, b: Point, c: Point) =>
  (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
function intersection(a: Point, b: Point, c: Point, d: Point): Vertex | null {
  const ca = cross(a, b, c),
    da = cross(a, b, d),
    ac = cross(c, d, a),
    bc = cross(c, d, b);
  if (ca * da >= 0 || ac * bc >= 0) return null;
  return { ...mix(a, b, ac / (ac - bc)), u: 0.5, v: 0.5 };
}
// A stable diagonal for convex quads. Only switch when it would fall outside.
export function surface(points: readonly Point[]) {
  const none = { kind: "none", vertices: [] as Vertex[], area: 0 };
  if (
    points.length !== 4 ||
    points.some((p) => !p || !(Math.abs(p.x) <= 4 && Math.abs(p.y) <= 4))
  )
    return none;
  const [p, q, r, s] = points as Quad;
  const a = { ...p, u: 0, v: 1 },
    b = { ...q, u: 0, v: 0 },
    c = { ...r, u: 1, v: 0 },
    d = { ...s, u: 1, v: 1 };
  const x = intersection(a, b, c, d),
    y = intersection(b, c, d, a);
  let vs: Vertex[],
    kind = "quad";
  if (x) {
    vs = [x, b, c, x, d, a];
    kind = "split";
  } else if (y) {
    vs = [y, c, d, y, a, b];
    kind = "split";
  } else {
    const ac = cross(a, b, c) * cross(a, c, d),
      bd = cross(b, c, d) * cross(b, d, a);
    if (ac < 0 || bd < 0) kind = "concave";
    vs = ac < 0 ? [b, c, d, b, d, a] : [a, b, c, a, c, d];
  }
  const t = Math.abs(cross(vs[0]!, vs[1]!, vs[2]!)) * 0.5;
  const u = Math.abs(cross(vs[3]!, vs[4]!, vs[5]!)) * 0.5;
  const area = t + u;
  if (area < 0.000015) return { kind: "line", vertices: [], area };
  if (Math.min(t, u) < 0.00001) kind = "triangle";
  return { kind, vertices: vs, area };
}
