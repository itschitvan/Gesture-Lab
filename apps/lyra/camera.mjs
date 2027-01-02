import Vision from "./vision.worker.mjs?worker";
import { openCamera } from "../../packages/camera/index.ts";
// Keep only the newest camera timestamp while one bitmap is in flight.
export async function camera(video, signal, present, fail, running) {
  await openCamera(video, signal, () =>
    fail("Camera disconnected. Reconnect and press Start camera."),
  );
  let worker,
    callback,
    timer,
    busy = false,
    last = -1,
    latest = -1,
    delegate = "GPU";
  const native = !!video.requestVideoFrameCallback;
  function stop() {
    clearTimeout(timer);
    worker?.terminate();
    if (native) video.cancelVideoFrameCallback(callback);
    else cancelAnimationFrame(callback);
  }
  signal.addEventListener("abort", stop, { once: true });
  function load() {
    worker = new Vision();
    const current = worker;
    let stale = 0;
    function retry(error) {
      if (signal.aborted || current !== worker) return;
      stop();
      console.warn("LYRA", delegate, error);
      if (delegate === "GPU") {
        delegate = "CPU";
        busy = false;
        load();
      } else fail("Hand tracking unavailable. Retry or use pointer mode.");
    }
    worker.onerror = (e) => {
      e.preventDefault();
      retry(e.message);
    };
    worker.onmessage = ({ data }) => {
      if (current !== worker || signal.aborted) {
        data.frame?.close();
        return;
      }
      clearTimeout(timer);
      if (data.error) return retry(data.error);
      if (data.ready) {
        timer = setTimeout(() => retry("Camera not delivering frames"), 10000);
        schedule();
        return;
      }
      busy = false;
      if (!running()) data.frame.close();
      else if (delegate === "GPU" && performance.now() - data.t > 350) {
        data.frame.close();
        if (++stale >= 8) return retry("Repeated stale frames");
      } else {
        stale = 0;
        present(data, delegate);
      }
      capture();
    };
    timer = setTimeout(() => retry("Model timeout"), 20000);
    worker.postMessage({
      base: new URL(import.meta.env.BASE_URL, location.href).href,
      delegate,
    });
    function schedule() {
      callback = native
        ? video.requestVideoFrameCallback(sample)
        : requestAnimationFrame(sample);
    }
    function sample(now, metadata) {
      if (current !== worker || signal.aborted) return;
      schedule();
      latest = metadata?.mediaTime ?? video.currentTime;
      capture();
    }
    async function capture() {
      if (
        signal.aborted ||
        worker !== current ||
        !running() ||
        busy ||
        video.readyState < 2 ||
        last === latest
      )
        return;
      last = latest;
      busy = true;
      const t = performance.now();
      clearTimeout(timer);
      timer = setTimeout(() => retry("Inference timeout"), 3000);
      try {
        const frame = await createImageBitmap(video);
        if (signal.aborted || current !== worker) {
          frame.close();
          return;
        }
        worker.postMessage({ frame, t }, [frame]);
      } catch (e) {
        retry(e);
      }
    }
  }
  load();
}
