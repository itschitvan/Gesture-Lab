import { Euler } from "three";
import { modelAnchors, projectAnchor, faceTargets } from "./pose.ts";
import type { Registration } from "./tracking.ts";
import type { Point } from "../../../packages/gestures/index.ts";
import type { Scanner } from "./scanner.ts";

export function debugCanvas(canvas: HTMLCanvasElement, reg: Registration) {
  const ctx = canvas.getContext("2d")!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const dots = (pts: Point[], color: string, r: number) => {
    ctx.fillStyle = color;
    for (const v of pts) ctx.fillRect(v.x - r, v.y - r, 2 * r, 2 * r);
  };
  const line = (a: Point, b: Point, color: string) => {
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  };
  const raw = "#ff9975",
    filtered = "#58ffda",
    anchor = "#fff";
  if (reg.rawFace.length && reg.head) {
    dots(reg.rawFace, raw, 1.25);
    dots(reg.face, filtered, 0.85);
    const h = reg.head,
      targets = faceTargets(reg.face);
    const points = modelAnchors(h.jaw).map((a) => projectAnchor(h, a));
    points.forEach((v, i) => line(v, targets[i]!, anchor));
    dots(points, anchor, 2.6);
  }
  ctx.font = "bold 13px monospace";
  for (const hand of reg.hands.tracks) {
    if (hand.seen !== reg.time) continue;
    const p = hand.p;
    for (let i = 1; i <= 20; i++)
      line(p[i % 4 === 1 ? 0 : i - 1]!, p[i]!, anchor);
    dots(hand.raw, raw, 3.5);
    dots(p, filtered, 2.1);
    ctx.fillStyle = anchor;
    ctx.fillText(hand.side + " #" + hand.id, p[0]!.x + 7, p[0]!.y + 18);
  }
}
export function debugText(reg: Registration, windows: Scanner) {
  const h = reg.head;
  let pose = "Face   searching";
  if (h && reg.rawFace.length) {
    const e = new Euler().setFromQuaternion(h.q, "YXZ");
    pose =
      "Yaw / pitch / roll  " +
      [e.y, e.x, e.z]
        .map((v) => Math.round((v * 180) / Math.PI) + "°")
        .join("  ") +
      "\nEye fit  " +
      ((h.residuals[0]! + h.residuals[1]!) / 2).toFixed(1) +
      " px   Chin  " +
      h.residual.toFixed(1) +
      " px";
  }
  const hands = reg.hands.tracks.filter((a) => a.seen === reg.time);
  return [
    pose,
    "Hands   " +
      (hands.map((a) => a.side + " #" + a.id).join("  ") || "searching"),
    "Input   " + windows.state,
    "Coral raw · Mint filtered",
    "White anchors / joint axes",
  ].join("\n");
}
