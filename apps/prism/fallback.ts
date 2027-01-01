// A bounded static-image path for machines without a WebGL context.
// Cache three portrait treatments once. Never read or process video pixels here.
import { surface, clamp } from "./geometry.ts";
import type { Frame } from "./render.ts";
function plates(image: HTMLImageElement) {
  const n = 800;
  const canvas = () => {
    const c = document.createElement("canvas");
    c.width = c.height = n;
    return c;
  };
  const base = canvas().getContext("2d")!;
  base.drawImage(image, 0, 0, n, n);
  const rgba = base.getImageData(0, 0, n, n).data;
  const values = Float32Array.from(
    { length: n * n },
    (_, i) => rgba[i * 4]! / 255,
  );
  const colors = [
    [6, 2, 25],
    [79, 5, 160],
    [9, 56, 255],
    [12, 245, 235],
    [255, 242, 33],
    [255, 38, 7],
    [255, 242, 210],
  ];
  return [0, 1, 2].map((effect) => {
    const c = canvas(),
      cx = c.getContext("2d")!,
      out = cx.createImageData(n, n);
    const at = (i: number) => values[i] ?? 0;
    for (let i = 0; i < n * n; i++) {
      const y = at(i);
      const edge =
        effect === 1
          ? clamp(
              (Math.hypot(
                at(i + 2) - at(i - 2),
                at(i + n * 2) - at(i - n * 2),
              ) -
                0.018) *
                8,
            )
          : 0;
      const heat = clamp((y - 0.45) * 1.26 + 0.47) * 6;
      const j = Math.min(5, Math.floor(heat));
      for (let channel = 0; channel < 3; channel++) {
        let value: number;
        if (effect === 0) {
          const tint =
            0.52 +
            0.48 *
              Math.cos(2 * Math.PI * (y * 0.82 + [0.17, 0.5, 0.81][channel]!));
          value =
            255 *
            (tint * (0.42 + 1.1 * y) +
              0.15 * y +
              2.2 * (at(i + 17 * (1 - channel)) - y));
        } else if (effect === 1)
          value = 9 + edge * [40 + 200 * y, 218 - 125 * y, 255][channel]!;
        else
          value =
            colors[j]![channel]! * (1 - heat + j) +
            colors[j + 1]![channel]! * (heat - j);
        out.data[4 * i + channel] = value;
      }
      out.data[4 * i + 3] = 255;
    }
    cx.putImageData(out, 0, 0);
    return c;
  });
}
export function fallback(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d", { alpha: false })!;
  let key = "";
  let image: HTMLImageElement,
    cache: HTMLCanvasElement[] = [];
  return {
    backend: "Canvas 2D",
    upload(source: TexImageSource) {
      if (source instanceof HTMLImageElement && source !== image) {
        image = source;
        cache = plates(source);
      }
    },
    draw(frame: Frame) {
      const { points, center, scale } = frame;
      const { width: w, height: h } = canvas;
      const state = JSON.stringify([
        w,
        h,
        points,
        scale,
        center,
        frame.light,
        frame.stretch > 0.5,
        frame.weights.map((x) => Math.round(x * 250)),
      ]);
      if (key === state) return surface(points).kind;
      key = state;
      const sw = w / scale.x,
        sh = h / scale.y,
        l = center.x * w - sw / 2,
        t = center.y * h - sh / 2;
      ctx.fillStyle = "black";
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(image, l, t, sw, sh);
      const mesh = surface(points);
      const list = mesh.vertices;
      for (let i = 0; i < list.length; i += 3) {
        const a = list[i]!,
          b = list[i + 1]!,
          c = list[i + 2]!;
        ctx.save();
        ctx.beginPath();
        for (const p of [a, b, c]) ctx.lineTo(p.x * w, p.y * h);
        ctx.closePath();
        ctx.clip();
        if (frame.stretch > 0.5) {
          const x = b.u - a.u,
            y = b.v - a.v,
            r = c.u - a.u,
            s = c.v - a.v,
            det = x * s - r * y;
          if (Math.abs(det) > 1e-6) {
            const xx = (w * ((b.x - a.x) * s - (c.x - a.x) * y)) / det;
            const xy = (h * ((b.y - a.y) * s - (c.y - a.y) * y)) / det;
            const yx = (w * ((c.x - a.x) * x - (b.x - a.x) * r)) / det;
            const yy = (h * ((c.y - a.y) * x - (b.y - a.y) * r)) / det;
            ctx.transform(
              xx,
              xy,
              yx,
              yy,
              a.x * w - xx * a.u - yx * a.v,
              a.y * h - xy * a.u - yy * a.v,
            );
          }
        }
        cache.forEach((plate, j) => {
          if (frame.weights[j]! < 0.005) return;
          ctx.globalAlpha = frame.weights[j]! * Math.min(1, mesh.area / 0.0018);
          ctx.filter = j === 1 && frame.light ? "invert(1)" : "none";
          if (frame.stretch > 0.5)
            ctx.drawImage(
              plate,
              -0.16 / 0.68,
              -0.16 / 0.68,
              1 / 0.68,
              1 / 0.68,
            );
          else ctx.drawImage(plate, l, t, sw, sh);
        });
        ctx.restore();
      }
      return mesh.kind;
    },
    close() {
      cache = [];
    },
  };
}
