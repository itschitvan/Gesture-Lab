import { filter } from "../apps/prism/tracking.ts";
import { smoothPoint } from "../packages/gestures/index.ts";
const dt = 1000 / 30;
const fixed = smoothPoint(40);
const raw = [],
  adaptive = [],
  ema = [];
let last;
for (let i = 0; i < 300; i++) {
  const p = {
    x: 0.5 + 0.003 * Math.sin(i * 1.98) + 0.001 * Math.cos(i * 0.97),
    y: 0.5,
  };
  raw.push(p.x);
  last = last ? filter(last, p, dt) : p;
  adaptive.push(last.x);
  ema.push(fixed(p, i * dt).x);
}
const rms = (a) =>
  Math.sqrt(a.slice(30).reduce((acc, x) => acc + (x - 0.5) ** 2, 0) / 270) *
  960;
const step = (name, arr, fn) => {
  let x = arr.at(-1),
    i = 0;
  while (x < 0.635 && i < 30) {
    x = fn(x, i);
    i++;
  }
  console.log(
    name,
    rms(arr).toFixed(3),
    "px RMS, 90% step reached on sample",
    i,
  );
};
step("Raw", raw, () => 0.65);
step("EMA 40 ms", ema, (_, i) => fixed({ x: 0.65, y: 0.5 }, (300 + i) * dt).x);
step(
  "Adaptive",
  adaptive,
  (x) => filter({ x, y: 0.5 }, { x: 0.65, y: 0.5 }, dt).x,
);
