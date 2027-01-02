import { Matrix4, Quaternion, Vector3 } from "three";
import { clamp } from "../geometry.ts";
import { dist, type XYZ } from "./scanner.ts";

export type Head = {
  x: number;
  y: number;
  scale: number;
  q: Quaternion;
  jaw: number;
  heightScale?: number;
  focal?: number;
  cx?: number;
  cy?: number;
};
export type Lens = { focal: number; cx: number; cy: number };
const hinge = new Vector3(0, -0.036, -0.165);
export function modelAnchors(jaw: number) {
  const chin = new Vector3(0, -0.222, 0.014)
    .sub(hinge)
    .applyAxisAngle(new Vector3(1, 0, 0), 0.34 * jaw)
    .add(hinge);
  // In the recentered GLB, +X is landmark 33 after mirroring.
  return [
    new Vector3(0.0785, 0, 0),
    new Vector3(-0.0785, 0, 0),
    new Vector3(0, -0.067, 0.06),
    new Vector3(0.169, -0.044, -0.102),
    new Vector3(-0.169, -0.044, -0.102),
    chin,
  ];
}
export function projectAnchor(head: Head, point: Vector3) {
  const r = point
    .clone()
    .multiply(
      new Vector3(head.scale, head.heightScale ?? head.scale, head.scale),
    )
    .applyQuaternion(head.q);
  const cx = head.cx ?? 0,
    cy = head.cy ?? 0,
    s = 1 / Math.max(0.35, 1 - r.z / (head.focal ?? Infinity));
  return {
    x: cx + (head.x + r.x - cx) * s,
    y: cy + (head.y - r.y - cy) * s,
    z: r.z,
  };
}
export function faceTargets(face: XYZ[]) {
  const mid = (a: number, b: number) => ({
    x: (face[a]!.x + face[b]!.x) / 2,
    y: (face[a]!.y + face[b]!.y) / 2,
  });
  return [
    mid(33, 133),
    mid(362, 263),
    face[1]!,
    face[234]!,
    face[454]!,
    face[152]!,
  ];
}
export function headPose(
  face: XYZ[],
  matrix: number[],
  jaw: number,
  lens?: Lens,
  prior?: Head,
  dt = 33,
) {
  const targets = faceTargets(face),
    l = targets[0]!,
    r = targets[1]!;
  const q = new Quaternion()
    .setFromRotationMatrix(
      new Matrix4().extractRotation(new Matrix4().fromArray(matrix)),
    )
    .normalize();
  q.y *= -1;
  q.z *= -1;
  if (prior) {
    const d = prior.q.angleTo(q);
    q.copy(
      prior.q
        .clone()
        .slerp(
          q,
          Math.min(
            1,
            1 - Math.exp(-dt / 34) + d * 1.8,
            (dt * 0.012) / Math.max(0.001, d),
          ),
        ),
    );
    jaw = prior.jaw + (jaw - prior.jaw) * (1 - Math.exp(-dt / 40));
  }
  const axis = new Vector3(1, 0, 0).applyQuaternion(q);
  const eyes = dist(l, r),
    initial = eyes / (0.157 * Math.max(0.43, Math.hypot(axis.x, axis.y)));
  const head = {
    x: (l.x + r.x) / 2,
    y: (l.y + r.y) / 2,
    q,
    jaw,
    scale: initial,
    heightScale: initial,
    ...lens,
  };
  const anchors = modelAnchors(jaw);
  // Solve the perspective reprojection equations in screen units. Eyes provide
  // the primary constraint. Downweight outlying cheeks on a foreshortened face.
  if (lens && initial > 0) {
    const { cx, cy, focal } = lens;
    let vertical = initial;
    for (let it = 0; it < 3; it++) {
      let xx = 0,
        xy = 0,
        yy = 0,
        bx = 0,
        by = 0;
      const rows = anchors.map((a, i) => {
        const target = targets[i]!,
          ex = projectAnchor(head, a);
        const weight =
          [5, 5, 1.25, 0.58, 0.58, 1.4][i]! /
          Math.max(1, dist(ex, target) / Math.max(2, 0.12 * eyes));
        const u = new Vector3(a.x, 0, a.z).applyQuaternion(q),
          v = new Vector3(0, a.y, 0).applyQuaternion(q);
        const co = (d: Vector3) =>
          [
            d.x + ((target.x - cx) * d.z) / focal,
            -d.y + ((target.y - cy) * d.z) / focal,
          ] as const;
        return { u: co(u), v: co(v), weight, target };
      });
      for (const { u, v, weight, target } of rows) {
        const dx = target.x - head.x,
          dy = target.y - head.y;
        xx += weight * (u[0] ** 2 + u[1] ** 2);
        xy += weight * (u[0] * v[0] + u[1] * v[1]);
        yy += weight * (v[0] ** 2 + v[1] ** 2);
        bx += weight * (u[0] * dx + u[1] * dy);
        by += weight * (v[0] * dx + v[1] * dy);
      }
      const det = xx * yy - xy * xy;
      if (det < 1e-8) break;
      head.scale = clamp(
        (bx * yy - by * xy) / det,
        initial * 0.73,
        initial * 1.27,
      );
      vertical = clamp(
        (by * xx - bx * xy) / det,
        head.scale * 0.8,
        head.scale * 1.18,
      );
      head.heightScale = vertical;
      if (prior) {
        const a = clamp(
          1 - Math.exp(-dt / 48) + Math.abs(initial / prior.scale - 1) * 2,
          0,
          1,
        );
        head.scale =
          prior.scale +
          (clamp(head.scale, prior.scale * 0.8, prior.scale * 1.22) -
            prior.scale) *
            a;
        head.heightScale =
          (prior.heightScale ?? prior.scale) * (1 - a) + vertical * a;
      }
      let x = 0,
        y = 0,
        total = 0;
      for (const { u, v, weight, target } of rows) {
        x += weight * (target.x - u[0] * head.scale - v[0] * head.heightScale);
        y += weight * (target.y - u[1] * head.scale - v[1] * head.heightScale);
        total += weight;
      }
      head.x = x / total;
      head.y = y / total;
    }
  }
  const residuals = anchors.map((a, i) =>
    dist(projectAnchor(head, a), targets[i]!),
  );
  return { ...head, residual: residuals[5]!, residuals };
}
