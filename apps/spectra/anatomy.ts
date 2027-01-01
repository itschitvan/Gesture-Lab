import type { Point, Size } from "../../packages/gestures/index.ts";
import type { FacePose } from "./geometry.ts";

// Original vector illustration in units of outer-eye separation. Not a medical rendering.
export function skull(
  ctx: CanvasRenderingContext2D,
  pose: FacePose,
  opacity: number,
) {
  if (!opacity) return;
  ctx.save();
  ctx.translate(pose.x, pose.y);
  ctx.rotate(pose.angle);
  ctx.scale(pose.scale, pose.scale);
  ctx.globalAlpha *= opacity;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  const grad = ctx.createLinearGradient(-0.9, -1.0, 0.8, 1.3);
  grad.addColorStop(0, "#f5f4ff");
  grad.addColorStop(0.35, "#b9c6f6");
  grad.addColorStop(0.72, "#6a7fa8");
  grad.addColorStop(1, "#dceafa");
  ctx.strokeStyle = "#e8e9ff";
  ctx.lineWidth = 0.024;
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(0, -1.12);
  ctx.bezierCurveTo(-0.68, -1.13, -1.02, -0.72, -0.98, -0.12);
  ctx.bezierCurveTo(-0.98, 0.18, -0.87, 0.37, -0.73, 0.5);
  ctx.lineTo(-0.54, 0.57);
  ctx.quadraticCurveTo(-0.59, 0.77, -0.42, 0.89);
  ctx.lineTo(-0.4, 1.05);
  ctx.quadraticCurveTo(0, 1.27, 0.4, 1.05);
  ctx.lineTo(0.42, 0.89);
  ctx.quadraticCurveTo(0.59, 0.77, 0.54, 0.57);
  ctx.lineTo(0.73, 0.5);
  ctx.bezierCurveTo(0.87, 0.37, 0.98, 0.18, 0.98, -0.12);
  ctx.bezierCurveTo(1.02, -0.72, 0.68, -1.13, 0, -1.12);
  ctx.fill();
  ctx.stroke();
  // Scalloped eye sockets, cheekbones and nasal opening.
  ctx.fillStyle = "#162638";
  ctx.strokeStyle = "#586c93";
  ctx.lineWidth = 0.038;
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(side, 1);
    ctx.beginPath();
    ctx.moveTo(0.1, -0.05);
    ctx.bezierCurveTo(0.21, -0.31, 0.69, -0.36, 0.8, -0.06);
    ctx.bezierCurveTo(0.84, 0.21, 0.58, 0.39, 0.38, 0.29);
    ctx.bezierCurveTo(0.2, 0.23, 0.12, 0.15, 0.1, -0.05);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = "#e5e8ff";
    ctx.lineWidth = 0.018;
    ctx.beginPath();
    ctx.moveTo(0.15, -0.35);
    ctx.quadraticCurveTo(0.46, -0.48, 0.78, -0.29);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0.32, 0.37);
    ctx.quadraticCurveTo(0.65, 0.43, 0.76, 0.29);
    ctx.stroke();
    ctx.strokeStyle = "#7c9aba";
    ctx.lineWidth = 0.022;
    ctx.beginPath();
    ctx.moveTo(0.87, -0.65);
    ctx.lineTo(0.65, -0.6);
    ctx.lineTo(0.55, -0.65);
    ctx.stroke();
    ctx.restore();
  }
  ctx.fillStyle = "#162638";
  ctx.beginPath();
  ctx.moveTo(0, 0.16);
  ctx.bezierCurveTo(-0.08, 0.24, -0.25, 0.43, -0.19, 0.61);
  ctx.quadraticCurveTo(0, 0.52, 0.19, 0.61);
  ctx.bezierCurveTo(0.25, 0.43, 0.08, 0.24, 0, 0.16);
  ctx.fill();
  ctx.stroke();
  // Mandible and separate rows of teeth.
  ctx.fillStyle = "#2b385a";
  ctx.beginPath();
  ctx.ellipse(0, 0.83, 0.46, 0.19, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 0.015;
  ctx.strokeStyle = "#647399";
  ctx.fillStyle = "#e9ecfc";
  for (let row = 0; row < 2; row++)
    for (let i = 0; i < 8; i++) {
      const x = (i - 3.5) * 0.093 - 0.038,
        y = 0.675 + row * (0.145 + (pose.jaw ?? 0)) + Math.abs(i - 3.5) * 0.009;
      ctx.beginPath();
      ctx.roundRect(x, y, 0.078, 0.13, [0.021, 0.021, 0.018, 0.018]);
      ctx.fill();
      ctx.stroke();
    }
  ctx.lineWidth = 0.024;
  ctx.strokeStyle = "#d5def6";
  ctx.beginPath();
  ctx.moveTo(-0.49, 0.91 + (pose.jaw ?? 0));
  ctx.quadraticCurveTo(0, 1.23 + (pose.jaw ?? 0), 0.49, 0.91 + (pose.jaw ?? 0));
  ctx.stroke();
  ctx.strokeStyle = "#86a1bc";
  ctx.lineWidth = 0.016;
  ctx.beginPath();
  ctx.moveTo(0, -1.04);
  ctx.lineTo(-0.04, -0.86);
  ctx.lineTo(0.02, -0.72);
  ctx.lineTo(-0.03, -0.61);
  ctx.lineTo(0.02, -0.48);
  ctx.stroke();
  ctx.restore();
}

const fingers = [
  [0, 1, 2, 3, 4],
  [0, 5, 6, 7, 8],
  [0, 9, 10, 11, 12],
  [0, 13, 14, 15, 16],
  [0, 17, 18, 19, 20],
] as const;
export function handBones(
  ctx: CanvasRenderingContext2D,
  points: readonly Point[],
  opacity: number,
) {
  if (points.length < 21 || !opacity) return;
  const wrist = points[0]!,
    middle = points[9]!;
  const palm = Math.hypot(wrist.x - middle.x, wrist.y - middle.y);
  const bone = Math.max(3, Math.min(12, palm * 0.07));
  ctx.save();
  ctx.globalAlpha *= opacity;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const chain of fingers) {
    for (let i = 1; i < chain.length; i++) {
      const a = points[chain[i - 1]!]!,
        b = points[chain[i]!]!;
      const angle = Math.atan2(b.y - a.y, b.x - a.x),
        d = Math.hypot(b.x - a.x, b.y - a.y);
      if (d < 1) continue;
      ctx.save();
      ctx.translate(a.x, a.y);
      ctx.rotate(angle);
      ctx.strokeStyle = "#293c61";
      ctx.lineWidth = bone + 3;
      ctx.beginPath();
      ctx.moveTo(bone * 0.45, 0);
      ctx.lineTo(d - bone * 0.45, 0);
      ctx.stroke();
      const g = ctx.createLinearGradient(0, -bone / 2, 0, bone / 2);
      g.addColorStop(0, "#eaf4ff");
      g.addColorStop(0.47, "#aab9ec");
      g.addColorStop(1, "#5e7faa");
      ctx.strokeStyle = g;
      ctx.lineWidth = bone * (i === 1 ? 1.3 : 1);
      ctx.beginPath();
      ctx.moveTo(bone * 0.45, 0);
      ctx.lineTo(Math.max(bone * 0.45, d - bone * 0.45), 0);
      ctx.stroke();
      ctx.restore();
    }
  }
  for (const p of points) {
    ctx.fillStyle = "#dfe4ff";
    ctx.strokeStyle = "#5a799f";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(p.x, p.y, bone * 0.48, 0, 2 * Math.PI);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

export function demoAnatomy(view: Size) {
  const scale = Math.min(view.width * 0.24, view.height * 0.23);
  const face = {
    x: view.width * 0.56,
    y: view.height * 0.39,
    scale,
    angle: -0.055,
  };
  const handScale = Math.min(view.width * 0.21, view.height * 0.25);
  const makeHand = (
    cx: number,
    cy: number,
    s: number,
    flip: number,
  ): Point[] => {
    const coords = [
      [0, 0.58],
      [-0.28, 0.36],
      [-0.49, 0.12],
      [-0.62, -0.1],
      [-0.75, -0.3],
      [-0.29, -0.02],
      [-0.35, -0.43],
      [-0.35, -0.7],
      [-0.32, -0.94],
      [-0.04, -0.06],
      [-0.06, -0.54],
      [-0.06, -0.83],
      [-0.05, -1.07],
      [0.18, -0.02],
      [0.2, -0.4],
      [0.23, -0.66],
      [0.23, -0.88],
      [0.36, 0.1],
      [0.43, -0.17],
      [0.48, -0.38],
      [0.5, -0.58],
    ];
    return coords.map((p) => ({
      x: cx + (p[0] ?? 0) * s * flip,
      y: cy + (p[1] ?? 0) * s,
    }));
  };
  return {
    face,
    hands: [
      makeHand(view.width * 0.25, view.height * 0.71, handScale, -1),
      makeHand(view.width * 0.87, view.height * 0.72, handScale * 0.8, 1),
    ],
  };
}

export function drawDemo(
  ctx: CanvasRenderingContext2D,
  view: Size,
  face: FacePose,
  hands: Point[][],
) {
  const { width: w, height: h } = view;
  const bg = ctx.createRadialGradient(
    w * 0.58,
    h * 0.4,
    0,
    w * 0.54,
    h * 0.45,
    Math.max(w, h) * 0.76,
  );
  bg.addColorStop(0, "#2e324a");
  bg.addColorStop(0.5, "#1e2538");
  bg.addColorStop(1, "#0b101b");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  ctx.save();
  ctx.translate(face.x, face.y);
  ctx.rotate(face.angle);
  ctx.scale(face.scale, face.scale);
  const body = ctx.createLinearGradient(-1, -1, 1, 2);
  body.addColorStop(0, "#47506a");
  body.addColorStop(0.5, "#303951");
  body.addColorStop(1, "#141c2e");
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(-2.4, 3);
  ctx.quadraticCurveTo(-2.25, 1.44, -0.73, 1.24);
  ctx.lineTo(-0.49, 0.65);
  ctx.lineTo(0.49, 0.65);
  ctx.lineTo(0.73, 1.24);
  ctx.quadraticCurveTo(2.25, 1.44, 2.4, 3);
  ctx.closePath();
  ctx.fill();
  const g = ctx.createLinearGradient(-1.1, -1, 1, 1);
  g.addColorStop(0, "#65708a");
  g.addColorStop(0.55, "#3f4964");
  g.addColorStop(1, "#202a40");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(0, 0.02, 0.99, 1.32, 0, 0, 2 * Math.PI);
  ctx.fill();
  ctx.strokeStyle = "#788ca8";
  ctx.lineWidth = 0.014;
  ctx.stroke();
  ctx.fillStyle = "#1c2639";
  for (const sign of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(sign * 0.48, -0.02, 0.16, 0.065, 0, 0, 2 * Math.PI);
    ctx.fill();
  }
  ctx.strokeStyle = "#6e7d9a";
  ctx.beginPath();
  ctx.moveTo(0.02, 0.04);
  ctx.lineTo(-0.13, 0.5);
  ctx.lineTo(0.12, 0.52);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-0.3, 0.8);
  ctx.quadraticCurveTo(0, 0.85, 0.3, 0.8);
  ctx.stroke();
  ctx.restore();
  for (const points of hands) {
    ctx.strokeStyle = "#4b5871";
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (const chain of fingers) {
      ctx.lineWidth = Math.max(11, face.scale * 0.24);
      ctx.beginPath();
      for (let i = 0; i < chain.length; i++) {
        const p = points[chain[i]!]!;
        if (i) ctx.lineTo(p.x, p.y);
        else ctx.moveTo(p.x, p.y);
      }
      ctx.stroke();
    }
    ctx.fillStyle = "#4b5871";
    ctx.beginPath();
    for (const ix of [0, 1, 5, 9, 13, 17]) {
      const point = points[ix]!;
      if (ix === 0) ctx.moveTo(point.x, point.y);
      else ctx.lineTo(point.x, point.y);
    }
    ctx.closePath();
    ctx.fill();
  }
}
