import type { Point, Size } from "../../packages/gestures/index.ts";

export type Rect = { x: number; y: number; w: number; h: number };
export type FacePose = {
  x: number;
  y: number;
  scale: number;
  angle: number;
  jaw?: number;
};
export const clamp = (n: number, lo: number, hi: number) =>
  Math.max(lo, Math.min(hi, n));
const finite = (p: Point | undefined): p is Point =>
  !!p && Number.isFinite(p.x) && Number.isFinite(p.y);
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

export function handWindow(points: readonly Point[], view: Size): Rect | null {
  const thumb = points[4],
    index = points[8],
    wrist = points[0],
    middle = points[9];
  if (![thumb, index, wrist, middle].every(finite)) return null;
  if (!thumb || !index || !wrist || !middle) return null;
  const palm = distance(wrist, middle);
  if (palm < 3 || view.width <= 0 || view.height <= 0) return null;
  const center = { x: (thumb.x + index.x) / 2, y: (thumb.y + index.y) / 2 };
  const span = distance(thumb, index);
  const minW = Math.min(view.width, 100),
    minH = Math.min(view.height, 78);
  const w = clamp(
    Math.max(Math.abs(thumb.x - index.x) * 1.7, palm * 1.8, span * 1.1),
    minW,
    view.width * 0.85 + minW * 0.15,
  );
  const h = clamp(
    Math.max(Math.abs(thumb.y - index.y) * 1.7, palm * 1.4, span * 0.75),
    minH,
    view.height * 0.85 + minH * 0.15,
  );
  return {
    x: clamp(center.x - w / 2, 0, Math.max(0, view.width - w)),
    y: clamp(center.y - h / 2, 0, Math.max(0, view.height - h)),
    w,
    h,
  };
}

export function twoHandWindow(
  hands: readonly (readonly Point[])[],
  view: Size,
): Rect | null {
  const a = hands[0]?.[8],
    b = hands[1]?.[8];
  if (!finite(a) || !finite(b) || view.width <= 0 || view.height <= 0)
    return null;
  const x1 = clamp(Math.min(a.x, b.x), 0, view.width),
    x2 = clamp(Math.max(a.x, b.x), 0, view.width);
  const y1 = clamp(Math.min(a.y, b.y), 0, view.height),
    y2 = clamp(Math.max(a.y, b.y), 0, view.height);
  const w = Math.min(view.width, Math.max(90, x2 - x1)),
    h = Math.min(view.height, Math.max(76, y2 - y1));
  return {
    x: clamp((x1 + x2 - w) / 2, 0, Math.max(0, view.width - w)),
    y: clamp((y1 + y2 - h) / 2, 0, Math.max(0, view.height - h)),
    w,
    h,
  };
}
export function facePose(points: readonly Point[]): FacePose | null {
  let a = points[33],
    b = points[263];
  const nose = points[1];
  if (!finite(a) || !finite(b) || !finite(nose)) return null;
  if (a.x > b.x) [a, b] = [b, a];
  const scale = distance(a, b);
  if (scale < 8) return null;
  const angle = Math.atan2(b.y - a.y, b.x - a.x);
  // Eye-line midpoint is a stable anchor; blend nose x/y mildly for asymmetric poses.
  const mx = (a.x + b.x) / 2,
    my = (a.y + b.y) / 2;
  const dx = nose.x - mx,
    dy = nose.y - my;
  const nx = -Math.sin(angle),
    ny = Math.cos(angle);
  const depth = dx * nx + dy * ny;
  const lipA = points[13],
    lipB = points[14];
  const jaw =
    finite(lipA) && finite(lipB)
      ? clamp((distance(lipA, lipB) / scale) * 0.8, 0, 0.23)
      : 0;
  return {
    x: mx + nx * clamp(depth - scale * 0.45, -scale * 0.22, scale * 0.22) * 0.3,
    y: my + ny * clamp(depth - scale * 0.45, -scale * 0.22, scale * 0.22) * 0.3,
    scale,
    angle,
    jaw,
  };
}

export function interpolateRect(a: Rect, b: Rect, k: number): Rect {
  return {
    x: a.x + (b.x - a.x) * k,
    y: a.y + (b.y - a.y) * k,
    w: a.w + (b.w - a.w) * k,
    h: a.h + (b.h - a.h) * k,
  };
}
export function interpolatePose(a: FacePose, b: FacePose, k: number): FacePose {
  const wrap = Math.atan2(
    Math.sin(b.angle - a.angle),
    Math.cos(b.angle - a.angle),
  );
  return {
    x: a.x + (b.x - a.x) * k,
    y: a.y + (b.y - a.y) * k,
    scale: a.scale + (b.scale - a.scale) * k,
    angle: a.angle + wrap * k,
    jaw: (a.jaw ?? 0) + ((b.jaw ?? 0) - (a.jaw ?? 0)) * k,
  };
}

/** Age must never carry stale anatomy after tracking is lost. */
export function opacityAt(
  lastSeen: number,
  now: number,
  hold = 120,
  fade = 220,
): number {
  if (!Number.isFinite(lastSeen) || !Number.isFinite(now) || now < lastSeen)
    return 0;
  return clamp(1 - (now - lastSeen - hold) / fade, 0, 1);
}
export function demoRect(p: Point, view: Size, size: number): Rect {
  const w = Math.min(view.width, size);
  const h = Math.min(view.height, size * 0.76);
  return {
    x: clamp(p.x - w / 2, 0, Math.max(0, view.width - w)),
    y: clamp(p.y - h / 2, 0, Math.max(0, view.height - h)),
    w,
    h,
  };
}
