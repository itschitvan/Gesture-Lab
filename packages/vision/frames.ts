export function frameGate(hz: number) {
  if (!(hz > 0 && Number.isFinite(hz))) throw RangeError("Invalid rate");
  let lastMedia = -Infinity,
    lastTime = -Infinity;
  return (mediaSeconds: number, now: number) => {
    if (
      !Number.isFinite(mediaSeconds) ||
      !Number.isFinite(now) ||
      mediaSeconds <= lastMedia ||
      now - lastTime < 1000 / hz
    )
      return false;
    lastMedia = mediaSeconds;
    lastTime = now;
    return true;
  };
}

export function scheduleFrames(
  video: HTMLVideoElement,
  signal: AbortSignal,
  process: (timeMs: number) => void,
  hz = 24,
) {
  const take = frameGate(hz);
  const native = typeof video.requestVideoFrameCallback === "function";
  let id = 0;
  function queue() {
    if (!signal.aborted)
      id = native
        ? video.requestVideoFrameCallback(tick)
        : requestAnimationFrame(tick);
  }
  function tick(now: number, info?: VideoFrameCallbackMetadata) {
    if (signal.aborted) return;
    if (
      video.readyState >= 2 &&
      take(info?.mediaTime ?? video.currentTime, now)
    )
      process(now);
    queue();
  }
  signal.addEventListener(
    "abort",
    () => {
      if (native) video.cancelVideoFrameCallback(id);
      else cancelAnimationFrame(id);
    },
    { once: true },
  );
  queue();
}
