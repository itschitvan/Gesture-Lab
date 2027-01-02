import type { Size } from "../../../packages/gestures/index.ts";
import type { Rect } from "../geometry.ts";
import type { XYZ } from "./scanner.ts";

// Invert the mirrored, centered cover transform exactly once.
export function focusPoint(source: Size, view: Size, rect?: Rect) {
  const scale = Math.max(
    view.width / source.width,
    view.height / source.height,
  );
  return rect
    ? {
        x: source.width / 2 - (rect.x + rect.w / 2 - view.width / 2) / scale,
        y: source.height / 2 + (rect.y + rect.h / 2 - view.height / 2) / scale,
      }
    : { x: source.width / 2, y: source.height / 2 };
}

// A small face can disappear in a wide frame. After a miss, spend a
// subsequent inference on a square crop. Keep successful crops stable
// for the VIDEO tracker. Only fresh detections are ever published.
export class Search {
  private misses = 0;
  private region?: Rect;
  private size = "";
  next(source: Size, focus?: { x: number; y: number }) {
    const { width, height } = source;
    const size = width + "x" + height;
    if (this.size !== size) {
      this.size = size;
      this.misses = 0;
      this.region = undefined;
    }
    const full = { x: 0, y: 0, w: width, h: height };
    if (!focus) return full;
    if (this.region) return this.region;
    const step = this.misses % 4;
    if (!step) return full;
    const side = Math.round(
      Math.min(width, height) * [1, 1, 0.69, 0.48][step]!,
    );
    const offset = (v: number, n: number) =>
      Math.max(0, Math.min(n - side, Math.round(v - side / 2)));
    return {
      x: offset(focus.x, width),
      y: offset(focus.y, height),
      w: side,
      h: side,
    };
  }
  observe(crop: Rect, found: boolean) {
    if (found) {
      this.region = crop;
      this.misses = 0;
    } else {
      this.misses = this.region ? 0 : this.misses + 1;
      this.region = undefined;
    }
  }
}
export function restore(points: XYZ[], r: Rect, source: Size) {
  if (r.w === source.width && r.h === source.height) return points;
  return points.map((p) => ({
    x: (p.x * r.w + r.x) / source.width,
    y: (p.y * r.h + r.y) / source.height,
    z: (p.z * r.w) / source.width,
  }));
}
