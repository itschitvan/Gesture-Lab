import { project, type Size } from "../../../packages/gestures/index.ts";
import { headPose } from "./pose.ts";
import { dist, palmSpan, smooth, type XYZ } from "./scanner.ts";

export type Observation = {
  t: number;
  hands: XYZ[][];
  sides: string[];
  scores: number[];
  face?: XYZ[];
  matrix?: number[];
  jaw?: number;
};
export type Palm = {
  id: number;
  side: string;
  raw: XYZ[];
  p: XYZ[];
  seen: number;
  vx: number;
  vy: number;
  span: number;
};
const center = (p: XYZ[]) => ({
  x: (p[0]!.x + p[9]!.x) / 2,
  y: (p[0]!.y + p[9]!.y) / 2,
});
const finite = (p: XYZ) =>
  Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z);
type Detection = { p: XYZ[]; side: string; confidence: number };
function cost(a: Palm, b: Detection, t: number) {
  const dt = t - a.seen,
    origin = center(a.raw),
    next = center(b.p),
    size = Math.max(32, a.span, palmSpan(b.p));
  const prediction = {
    x: origin.x + a.vx * Math.min(85, dt),
    y: origin.y + a.vy * Math.min(85, dt),
  };
  const d = (0.65 * dist(prediction, next) + 0.35 * dist(origin, next)) / size;
  const shape = Math.abs(Math.log(a.span / palmSpan(b.p)));
  const wrong = a.side !== b.side && a.side !== "?" && b.confidence > 0.7;
  return d + 0.34 * shape + (wrong ? 1.15 : 0);
}
// With two hands we can try every injective assignment including missed
// detections. This avoids the first match stealing the other hand's identity.
export class HandTracks {
  private next = 1;
  private previous = -Infinity;
  private cadence = 33;
  tracks: Palm[] = [];
  update(raw: Detection[], t: number) {
    // An uneven detector cadence used to expire even consecutive detections
    // mid-drag. Widen the gate only on sustained slow input. A real miss
    // still uses the short limit and no prior pose is drawn during a miss.
    const retained = Math.min(850, Math.max(260, this.cadence * 3.4 + 70));
    const old = this.tracks.filter(
      (a) =>
        t - a.seen <= 260 ||
        (a.seen === this.previous && t - a.seen <= retained),
    );
    if (Number.isFinite(this.previous))
      this.cadence =
        0.65 * this.cadence + 0.35 * Math.min(600, t - this.previous);
    this.previous = t;
    let best: number[] = [],
      score = Infinity;
    function search(ids: number[], sum: number) {
      if (sum >= score) return;
      const d = raw[ids.length];
      if (!d) {
        best = ids;
        score = sum;
        return;
      }
      old.forEach((a, i) => {
        if (!ids.includes(i)) search([...ids, i], sum + cost(a, d, t));
      });
      search([...ids, -1], sum + 2.25);
    }
    search([], 0);
    const live = raw.map(({ p, side, confidence }, i) => {
      const a = old[best[i]!],
        dt = a ? Math.max(1, t - a.seen) : 200,
        span = palmSpan(p),
        c = center(p),
        prev = a ? center(a.raw) : c;
      return {
        id: a?.id ?? this.next++,
        raw: p,
        p: smooth(a?.p ?? [], p, dt, span),
        span,
        side: a && a.side !== "?" ? a.side : confidence > 0.65 ? side : "?",
        seen: t,
        vx: 0.35 * (a?.vx ?? 0) + (0.65 * (c.x - prev.x)) / dt,
        vy: 0.35 * (a?.vy ?? 0) + (0.65 * (c.y - prev.y)) / dt,
      };
    });
    this.tracks = live
      .concat(old.filter((_, i) => !best.includes(i)))
      .slice(0, 2);
    return live;
  }
}
export class Registration {
  hands = new HandTracks();
  face: XYZ[] = [];
  rawFace: XYZ[] = [];
  head?: ReturnType<typeof headPose>;
  seen = -Infinity;
  time = -Infinity;
  update(data: Observation, source: Size, view: Size) {
    const t = data.t;
    if (t <= this.time) return [];
    this.time = t;
    const span =
      source.width *
      Math.max(view.width / source.width, view.height / source.height);
    const map = (p: XYZ) => ({ ...project(p, source, view), z: -p.z * span });
    this.rawFace = [];
    if (
      data.face &&
      data.face.length >= 468 &&
      data.face.every(finite) &&
      data.matrix?.length === 16 &&
      data.matrix.every(Number.isFinite)
    ) {
      const raw = data.face.map(map),
        dt = t - this.seen,
        size = dist(raw[234]!, raw[454]!);
      if (size > 18 && dist(raw[33]!, raw[263]!) > 8) {
        const fresh =
          dt > 150 || !this.head || dist(raw[1]!, this.face[1]!) > size * 0.48;
        this.rawFace = raw;
        this.face = smooth(fresh ? [] : this.face, raw, dt, size * 0.5);
        this.head = headPose(
          this.face,
          data.matrix,
          data.jaw ?? 0,
          { cx: view.width / 2, cy: view.height / 2, focal: span * 1.13 },
          fresh ? undefined : this.head,
          dt,
        );
        this.seen = t;
      }
    }
    // The detector receives unmirrored pixels. Its handedness convention
    // assumes mirrored selfie input, so invert the anatomical labels once.
    const measurements = data.hands.flatMap((p, i) => {
      if (p.length !== 21 || !p.every(finite)) return [];
      const mapped = p.map(map);
      return palmSpan(mapped) < 10
        ? []
        : [
            {
              p: mapped,
              side:
                data.sides[i] === "Left"
                  ? "Right"
                  : data.sides[i] === "Right"
                    ? "Left"
                    : "?",
              confidence: data.scores[i] ?? 0,
            },
          ];
    });
    return this.hands.update(measurements, t);
  }
}
