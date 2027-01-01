import { test } from "node:test";
import assert from "node:assert/strict";
import { project, smoothPoint } from "../packages/gestures/index.ts";
import { frameGate } from "../packages/vision/frames.ts";
import { openCamera, cameraMessage } from "../packages/camera/index.ts";
const square = { width: 100, height: 100 };
test("mirror once and keep center fixed", () => {
  assert.deepEqual(project({ x: 0.25, y: 0.5 }, square, square), {
    x: 75,
    y: 50,
  });
  assert.equal(project({ x: 0.25, y: 0.5 }, square, square, false).x, 25);
});
test("cover crop preserves offscreen coordinates for hit testing", () => {
  assert.equal(
    project({ x: 0, y: 0 }, { width: 200, height: 100 }, square).x,
    150,
  );
  assert.equal(
    project({ x: 0.5, y: 0 }, { width: 100, height: 200 }, square).y,
    -50,
  );
  assert.throws(
    () => project({ x: 0, y: 0 }, { width: 0, height: 0 }, square),
    RangeError,
  );
});
test("filter independent of frame subdivision", () => {
  const a = smoothPoint(),
    b = smoothPoint(),
    p = { x: 0, y: 0 },
    q = { x: 1, y: 1 };
  a(p, 0);
  b(p, 0);
  b(q, 20);
  assert.ok(Math.abs(a(q, 40).x - b(q, 40).x) < 1e-9);
});
test("no stale motion on loss or long pause", () => {
  const f = smoothPoint();
  f({ x: 0, y: 0 }, 0);
  assert.equal(f(null, 20), null);
  assert.equal(f({ x: 1, y: 1 }, 40).x, 1);
  assert.equal(f({ x: 0, y: 0 }, 220).x, 0);
});
test("skip duplicate, stale and over-budget frames", () => {
  const take = frameGate(20);
  assert.deepEqual(
    [
      [0, 0],
      [0, 51],
      [0.1, 60],
      [0.11, 65],
      [0.09, 120],
      [0.2, 125],
    ].map((p) => take(...p)),
    [true, false, true, false, false, true],
  );
});
test("permission denial is actionable", () =>
  assert.match(
    cameraMessage(new DOMException("", "NotAllowedError")),
    /site settings/,
  ));
test("late permission grant releases tracks without playing", async () => {
  const ctrl = new AbortController();
  let stopped = 0;
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: {
      getUserMedia: async (options) => {
        assert.equal(options.audio, false);
        ctrl.abort();
        return {
          getTracks: () => [
            {
              stop() {
                stopped++;
              },
            },
          ],
        };
      },
    },
  });
  try {
    await assert.rejects(
      openCamera({}, ctrl.signal, () => {}),
      { name: "AbortError" },
    );
    assert.equal(stopped, 1);
  } finally {
    delete navigator.mediaDevices;
  }
});
import { readFileSync } from "node:fs";
test("every entry restricts connections to the local origin", () => {
  for (const path of ["", "lyra/", "prism/", "spectra/", "check/"]) {
    const html = readFileSync("apps/" + path + "index.html", "utf8");
    assert.match(
      html,
      /http-equiv="Content-Security-Policy"\s+content="[^"]*connect-src 'self';/,
    );
  }
});
test("active stream stops exactly once on repeated cancellation", async () => {
  const ctrl = new AbortController();
  let stopped = 0;
  const track = Object.assign(new EventTarget(), {
    stop() {
      stopped++;
    },
  });
  const stream = { getVideoTracks: () => [track], getTracks: () => [track] };
  const video = { play: async () => {}, pause: () => {} };
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: { getUserMedia: async () => stream },
  });
  try {
    await openCamera(video, ctrl.signal, () => {});
    assert.equal(video.srcObject, stream);
    ctrl.abort();
    ctrl.abort();
    assert.equal(stopped, 1);
    assert.equal(video.srcObject, null);
  } finally {
    delete navigator.mediaDevices;
  }
});
