// Orthographic demo renderer for devices that cannot create a WebGL context.
import { Matrix3, Mesh, Vector3, type Scene } from "three";
export function softwareRenderer(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d")!;
  let image: ImageData,
    depth: Float32Array,
    k = 1,
    buffer = new Float32Array(0);
  const vec = new Vector3(),
    normal = new Matrix3();
  function resize(w: number, h: number) {
    k = Math.min(1, 1200 / Math.max(w, h));
    canvas.width = Math.round(w * k);
    canvas.height = Math.round(h * k);
    image = ctx.createImageData(canvas.width, canvas.height);
    depth = new Float32Array(canvas.width * canvas.height);
  }
  function render(scene: Scene) {
    scene.updateMatrixWorld();
    depth.fill(-Infinity);
    image.data.fill(0);
    const w = image.width,
      h = image.height,
      color = image.data;
    scene.traverseVisible((o) => {
      if (!(o instanceof Mesh) || !o.material.colorWrite) return;
      const { position: p, normal: n } = o.geometry.attributes,
        idx = o.geometry.index?.array;
      const alpha = o.material.uniforms.power.value;
      if (buffer.length < p.count * 4) buffer = new Float32Array(p.count * 4);
      const v = buffer;
      normal.getNormalMatrix(o.matrixWorld);
      for (let i = 0; i < p.count; i++) {
        const j = 4 * i;
        vec.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld);
        const lens = o.material.uniforms.lens.value;
        if (lens.z > 0) {
          const scale = 1 / Math.max(0.35, 1 - vec.z / lens.z);
          vec.x = lens.x + (vec.x - lens.x) * scale;
          vec.y = lens.y + (vec.y - lens.y) * scale;
        }
        v[j] = vec.x * k;
        v[j + 1] = -vec.y * k;
        v[j + 2] = vec.z;
        vec.fromBufferAttribute(n, i).applyNormalMatrix(normal);
        const lit = Math.max(0, -0.48 * vec.x + 0.83 * vec.y + 0.3 * vec.z);
        v[j + 3] =
          (0.135 + 0.42 * lit + 1.15 * (1 - Math.abs(vec.z)) ** 2) * alpha;
      }
      for (let i = 0; i < (idx?.length ?? p.count); i += 3) {
        const a = (idx ? idx[i] : i) * 4,
          b = (idx ? idx[i + 1] : i + 1) * 4,
          c = (idx ? idx[i + 2] : i + 2) * 4;
        const x = v[a]!,
          y = v[a + 1]!,
          x1 = v[b]!,
          y1 = v[b + 1]!,
          x2 = v[c]!,
          y2 = v[c + 1]!;
        const ux = x1 - x,
          uy = y1 - y,
          vx = x2 - x,
          vy = y2 - y,
          det = ux * vy - uy * vx;
        if (det >= -0.001) continue;
        const left = Math.max(0, Math.ceil(Math.min(x, x1, x2))),
          right = Math.min(w - 1, Math.max(x, x1, x2));
        const top = Math.max(0, Math.ceil(Math.min(y, y1, y2))),
          bottom = Math.min(h - 1, Math.max(y, y1, y2));
        for (let row = top; row <= bottom; row++)
          for (let col = left; col <= right; col++) {
            const j = row * w + col;
            const u = ((col - x) * vy - (row - y) * vx) / det,
              f = ((row - y) * ux - (col - x) * uy) / det,
              g = 1 - u - f;
            if (u < 0 || f < 0 || g < 0) continue;
            const z = g * v[a + 2]! + u * v[b + 2]! + f * v[c + 2]!;
            if (z <= depth[j]!) continue;
            depth[j] = z;
            const lum = g * v[a + 3]! + u * v[b + 3]! + f * v[c + 3]!;
            color[4 * j] = lum * (151 + 57 * lum);
            color[4 * j + 1] = lum * (141 + 66 * lum);
            color[4 * j + 2] = lum * 252;
            color[4 * j + 3] = 255;
          }
      }
    });
    ctx.putImageData(image, 0, 0);
  }
  return { resize, render };
}
