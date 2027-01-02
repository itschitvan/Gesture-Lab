// Module workers have a separate fetch context from the page. Keep SDK
// downloads on this origin, including when the host sets no worker CSP.
const localFetch = self.fetch.bind(self);
self.fetch = (input, init) => {
  const url = new URL(
    input instanceof Request ? input.url : String(input),
    self.location.href,
  );
  if (url.origin !== self.location.origin)
    return Promise.resolve(new Response(null, { status: 204 }));
  return localFetch(input, init);
};
import {
  FaceLandmarker,
  HandLandmarker,
  FilesetResolver,
} from "@mediapipe/tasks-vision";

let model: FaceLandmarker | HandLandmarker;
self.onmessage = async ({ data }) => {
  try {
    if (data.base) {
      const files = await FilesetResolver.forVisionTasks(
        data.base + "wasm",
        true,
      );
      files.wasmLoaderPath = data.js;
      files.wasmBinaryPath = data.wasm;
      const options = {
        baseOptions: {
          modelAssetPath: data.base + "models/" + data.kind + ".task",
          delegate: data.delegate,
        },
        runningMode: "VIDEO" as const,
      };
      if (data.kind === "face") {
        model = await FaceLandmarker.createFromOptions(files, {
          ...options,
          numFaces: 1,
          minFaceDetectionConfidence: 0.45,
          minFacePresenceConfidence: 0.45,
          outputFacialTransformationMatrixes: true,
          outputFaceBlendshapes: true,
        });
      } else {
        model = await HandLandmarker.createFromOptions(files, {
          ...options,
          numHands: 2,
          minHandDetectionConfidence: 0.42,
          minHandPresenceConfidence: 0.42,
          minTrackingConfidence: 0.45,
        });
      }
      self.postMessage({ ready: true });
      return;
    }
    const { bitmap, t } = data;
    const start = performance.now();
    if (model instanceof FaceLandmarker) {
      const f = model.detectForVideo(bitmap, t);
      self.postMessage({
        t,
        face: f.faceLandmarks[0],
        matrix: f.facialTransformationMatrixes[0]?.data,
        jaw:
          f.faceBlendshapes[0]?.categories.find(
            (c) => c.categoryName === "jawOpen",
          )?.score ?? 0,
        faceMs: performance.now() - start,
      });
    } else {
      const h = model.detectForVideo(bitmap, t);
      self.postMessage({
        t,
        hands: h.landmarks,
        sides: h.handedness.map((items) => items[0]?.categoryName),
        scores: h.handedness.map((items) => items[0]?.score),
        handMs: performance.now() - start,
      });
    }
  } catch (e) {
    self.postMessage({ error: String(e) });
  } finally {
    data.bitmap?.close();
  }
};
