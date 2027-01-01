export function cameraMessage(error: unknown): string {
  const name = error instanceof Error ? error.name : "";
  switch (name) {
    case "NotAllowedError":
      return "Camera blocked. Allow camera access in site settings, then retry.";
    case "NotFoundError":
      return "No camera found. Connect a camera and retry.";
    case "NotReadableError":
      return "Camera unavailable. Close other camera apps and retry.";
    case "NotSupportedError":
      return "Use a current browser on localhost or HTTPS with camera support.";
    case "AbortError":
      return "Camera interrupted. Start again when ready.";
    default:
      return "Could not start video. Check your camera settings and retry.";
  }
}

// A late permission grant must never reactivate a cancelled session.
export async function openCamera(
  video: HTMLVideoElement,
  signal: AbortSignal,
  onEnded: () => void,
) {
  signal.throwIfAborted();
  if (!navigator.mediaDevices?.getUserMedia)
    throw new DOMException("Camera API unavailable", "NotSupportedError");
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: {
      facingMode: { ideal: "user" },
      width: { ideal: 960 },
      height: { ideal: 540 },
      frameRate: { ideal: 30 },
    },
  });
  function release() {
    for (const track of stream.getTracks()) track.stop();
    if (video.srcObject === stream) {
      video.pause();
      video.srcObject = null;
    }
  }
  if (signal.aborted) {
    release();
    signal.throwIfAborted();
  }
  signal.addEventListener("abort", release, { once: true });
  for (const track of stream.getVideoTracks())
    track.addEventListener("ended", onEnded, { signal });
  video.muted = true;
  video.playsInline = true;
  video.srcObject = stream;
  try {
    await video.play();
    signal.throwIfAborted();
  } catch (error) {
    release();
    throw error;
  }
}
