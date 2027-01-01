export type Point = Readonly<{ x: number; y: number }>;
export type Size = Readonly<{ width: number; height: number }>;

// Map normalized raw video onto a centered object-fit:cover viewport in CSS pixels.
export function project(
  point: Point,
  source: Size,
  view: Size,
  mirror = true,
): Point {
  if (Math.min(source.width, source.height, view.width, view.height) <= 0)
    throw RangeError("Empty frame");
  const scale = Math.max(
    view.width / source.width,
    view.height / source.height,
  );
  return {
    x:
      view.width / 2 +
      ((mirror ? 1 - point.x : point.x) - 0.5) * source.width * scale,
    y: view.height / 2 + (point.y - 0.5) * source.height * scale,
  };
}

export function smoothPoint(tauMs = 40, resetMs = 150) {
  if (!(tauMs > 0 && resetMs > 0))
    throw RangeError("Expected positive milliseconds");
  let last: Point | null = null;
  let time = -Infinity;
  return (raw: Point | null, now: number): Point | null => {
    const dt = now - time;
    time = now;
    if (!last || !raw || dt <= 0 || dt >= resetMs) last = raw;
    else {
      const a = 1 - Math.exp(-dt / tauMs);
      last = {
        x: last.x + a * (raw.x - last.x),
        y: last.y + a * (raw.y - last.y),
      };
    }
    return last;
  };
}
