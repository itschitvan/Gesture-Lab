import * as T from "three";
import { palmSpan, type XYZ } from "./scanner.ts";

// A palm fan and tapered finger ribbons protect the real hand between bones.
// They write depth before the skull, leaving the camera color untouched.
export function silhouette(scene: T.Scene) {
  const g = new T.BufferGeometry(),
    positions = new T.BufferAttribute(new Float32Array((6 + 20 * 4) * 3), 3);
  g.setAttribute("position", positions);
  const index = [0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 5];
  for (let i = 0; i < 20; i++) {
    const n = 6 + 4 * i;
    index.push(n, n + 1, n + 2, n + 1, n + 3, n + 2);
  }
  g.setIndex(index);
  const mesh = new T.Mesh(
    g,
    new T.MeshBasicMaterial({ colorWrite: false, side: T.DoubleSide }),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  scene.add(mesh);
  function update(p: XYZ[], visible: boolean) {
    mesh.visible = visible;
    if (!visible) return;
    const span = palmSpan(p);
    [0, 1, 5, 9, 13, 17].forEach((id, i) =>
      positions.setXYZ(i, p[id]!.x, -p[id]!.y, 450),
    );
    for (let i = 0; i < 20; i++) {
      const a = p[i % 4 === 0 ? 0 : i]!,
        b = p[i + 1]!,
        n = 6 + 4 * i;
      const d = Math.max(0.01, Math.hypot(b.x - a.x, b.y - a.y)),
        r = span * (i % 4 === 0 ? 0.158 : 0.113) * (i >= 16 ? 0.84 : 1);
      const dx = (b.x - a.x) / d,
        dy = (b.y - a.y) / d;
      for (let j = 0; j < 4; j++) {
        const c = j < 2 ? a : b,
          ext = j < 2 ? -0.34 : 0.48,
          k = (j % 2 ? 1 : -1) * (j < 2 ? 1 : 0.85);
        positions.setXYZ(
          n + j,
          c.x + r * (dx * ext + dy * k),
          -c.y - r * (dy * ext - dx * k),
          450,
        );
      }
    }
    positions.needsUpdate = true;
  }
  return { update, dispose: () => mesh.material.dispose() };
}
