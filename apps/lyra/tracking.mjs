export const distance = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);
export const mix = (a, b, f) => ({
  x: a.x + f * (b.x - a.x),
  y: a.y + f * (b.y - a.y),
});
// Shared by the background and overlay in CSS pixels, before backing-store scaling.
export function cover(w, h, vw, vh) {
  const s = Math.max(w / vw, h / vh),
    width = vw * s,
    height = vh * s;
  return {
    width,
    height,
    point: (p) => ({
      x: w / 2 + (0.5 - p.x) * width,
      y: h / 2 + (p.y - 0.5) * height,
    }),
  };
}
const alpha = (hz, dt) => 1 / (1 + 1 / (2 * Math.PI * hz * dt));
// One Euro with a common xy cutoff and speed measured in palm lengths per second.
function filter(p, old, dt, size) {
  if (!old) return { ...p, raw: p, v: { x: 0, y: 0 } };
  const v = mix(
    old.v,
    { x: (p.x - old.raw.x) / dt, y: (p.y - old.raw.y) / dt },
    alpha(3, dt),
  );
  const cutoff = 3.8 + (9 * Math.hypot(v.x, v.y)) / size;
  return { ...mix(old, p, alpha(cutoff, dt)), raw: p, v };
}
export class Tracker {
  tracks = [];
  serial = 0;
  update(result, t, crop) {
    const live = this.tracks.filter((a) => t - a.t < 300);
    const obs = result.landmarks.flatMap((l, i) => {
      if (
        l.length !== 21 ||
        !l.every((p) => Number.isFinite(p?.x) && Number.isFinite(p?.y))
      )
        return [];
      const p = l.map(crop.point),
        cat = result.handedness?.[i]?.[0];
      const size = Math.max(12, distance(p[0], p[9]), distance(p[5], p[17]));
      return {
        p,
        size,
        center: mix(p[0], p[9], 0.65),
        side: cat?.categoryName,
        score: cat?.score,
        // Check raw separation as well as filtered tips for gesture intent.
        rawRatio: distance(p[4], p[8]) / size,
        depthGap:
          (Math.abs((l[4].z ?? 0) - (l[8].z ?? 0)) * (crop.width ?? 1)) / size,
      };
    });
    // Exhaustive one-to-one assignment for at most two observations.
    let best = Infinity,
      assignment = [];
    function match(i, used, cost) {
      if (cost >= best) return;
      if (i === obs.length) {
        best = cost;
        assignment = used;
        return;
      }
      const o = obs[i];
      for (const a of live) {
        if (used.includes(a)) continue;
        const ahead = Math.min(65, t - a.t);
        const predicted = {
          x: a.center.x + a.v.x * ahead,
          y: a.center.y + a.v.y * ahead,
        };
        const penalty =
          a.side !== o.side && a.score > 0.78 && o.score > 0.78 ? 1.25 : 0;
        const d = distance(o.center, predicted) / Math.max(o.size, a.size);
        if (d < 2.2)
          match(
            i + 1,
            [...used, a],
            cost + d + penalty + Math.abs(Math.log(o.size / a.size)),
          );
      }
      match(i + 1, [...used, null], cost + 2.6);
    }
    match(0, [], 0);
    const hands = obs.map((o, i) => {
      const a = assignment[i] ?? { id: ++this.serial, v: { x: 0, y: 0 } };
      const dt = Math.max(1, t - a.t),
        gap =
          !a.seen || dt > 190 || distance(a.center, o.center) > 1.45 * o.size;
      const points = o.p.map((p, k) =>
        filter(p, gap ? null : a.points[k], dt / 1000, o.size),
      );
      const v = gap
        ? { x: 0, y: 0 }
        : mix(
            a.v,
            {
              x: (o.center.x - a.center.x) / dt,
              y: (o.center.y - a.center.y) / dt,
            },
            0.65,
          );
      const ratio = distance(points[4], points[8]) / o.size;
      const closed = ratio < (a.closed ? 0.35 : 0.29);
      if (closed !== !!a.closed) {
        a.count = (a.count || 0) + 1;
        if (a.count === 1) a.origin = points[8];
        if (a.count >= 2 || (!closed && ratio > 0.52 && dt > 75)) {
          a.closed = closed;
          a.count = 0;
        }
      } else a.count = 0;
      const switched = a.seen && a.side !== o.side;
      return Object.assign(a, o, {
        points,
        t,
        v,
        gap,
        switched,
        ratio,
        seen: true,
      });
    });
    const missing = live.filter((a) => !hands.includes(a));
    for (const a of missing) {
      a.seen = false;
      a.count = 0;
    }
    this.tracks = [...hands, ...missing].slice(0, 2);
    return hands;
  }
}
