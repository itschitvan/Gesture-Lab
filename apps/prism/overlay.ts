import type { Hands } from "./tracking.ts";
import type { Point } from "./geometry.ts";
const chains = [
  [0, 1, 2, 3, 4],
  [0, 5, 6, 7, 8],
  [5, 9, 10, 11, 12],
  [9, 13, 14, 15, 16],
  [13, 17, 18, 19, 20],
  [0, 17],
];
type Sample = ReturnType<Hands["frame"]>;
export function drawOverlay(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  dots: Point[],
  quad: Point[],
  sample: Sample | null,
  technical: boolean,
  demo: boolean,
  alpha: number,
  markers = true,
  skeleton = false,
) {
  ctx.clearRect(0, 0, w, h);
  function path(points: Point[], loop: boolean, color: string) {
    if (!points.length) return;
    ctx.strokeStyle = color;
    ctx.beginPath();
    for (const p of points) ctx.lineTo(p.x * w, p.y * h);
    if (loop) ctx.closePath();
    ctx.stroke();
  }
  function circle(p: Point, size: number, color: string, fill = true) {
    ctx.beginPath();
    ctx.arc(p.x * w, p.y * h, size, 0, Math.PI * 2);
    if (fill) {
      ctx.fillStyle = color;
      ctx.fill();
    } else {
      ctx.strokeStyle = color;
      ctx.stroke();
    }
  }
  ctx.save();
  ctx.lineWidth = 1;
  ctx.globalAlpha = alpha;
  path(quad, true, demo ? "#ffffffc7" : "#ffffff90");
  if (technical || skeleton) {
    if (technical)
      path(
        quad.slice(0, 3).filter((_, i) => i !== 1),
        false,
        "#fff6",
      );
    if (sample)
      for (const hand of sample.live) {
        if (!hand) continue;
        ctx.globalAlpha = quad.length ? alpha : 1;
        const pts = hand.filtered.map(sample.map);
        for (const chain of chains)
          path(
            chain.map((i) => pts[i]!),
            false,
            "#ff5e66",
          );
        pts.forEach((p, i) => circle(p, i === 4 || i === 8 ? 5 : 2, "#83ff80"));
      }
  }
  ctx.globalAlpha = quad.length ? alpha : 1;
  if (markers || technical)
    dots.forEach((p, i) => {
      const radius = demo ? 6 : 4;
      circle(p, radius + 2, "#0007");
      circle(p, radius, "#fff");
      circle(p, radius + 4, "#ffffffb0", false);
      if (technical) {
        ctx.font = "12px monospace";
        ctx.fillStyle = "white";
        ctx.shadowColor = "black";
        ctx.shadowBlur = 4;
        ctx.fillText(
          (quad.length ? ["A4", "A8", "B8", "B4"][i] : "tip") +
            " " +
            (p.x * w).toFixed(0) +
            ", " +
            (p.y * h).toFixed(0),
          p.x * w + 12,
          p.y * h - 10,
        );
        ctx.shadowBlur = 0;
      }
    });
  ctx.restore();
}
