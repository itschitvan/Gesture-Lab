import {
  FaceLandmarker,
  HandLandmarker,
  FilesetResolver,
} from "@mediapipe/tasks-vision";
let face: FaceLandmarker, hands: HandLandmarker;
self.onmessage = async ({ data }) => {
  try {
    if (data.base) {
      const files = await FilesetResolver.forVisionTasks(
        data.base + "wasm",
        true,
      );
      const options = (model: string) => ({
        baseOptions: {
          modelAssetPath: data.base + "models/" + model + ".task",
        },
        runningMode: "VIDEO" as const,
      });
      files.wasmLoaderPath = data.js;
      files.wasmBinaryPath = data.wasm;
      face = await FaceLandmarker.createFromOptions(files, {
        ...options("face"),
        numFaces: 1,
        outputFacialTransformationMatrixes: true,
        outputFaceBlendshapes: true,
      });
      // A second import identity reinstalls the module factory consumed by the face task.
      files.wasmLoaderPath = data.js + "#hands";
      hands = await HandLandmarker.createFromOptions(files, {
        ...options("hand"),
        numHands: 2,
      });
      self.postMessage({ ready: true });
    } else {
      const { bitmap, t } = data;
      const t0 = performance.now(),
        f = face.detectForVideo(bitmap, t),
        t1 = performance.now();
      const h = hands.detectForVideo(bitmap, t);
      self.postMessage({
        t,
        face: f.faceLandmarks[0],
        matrix: f.facialTransformationMatrixes[0]?.data,
        jaw:
          f.faceBlendshapes[0]?.categories.find(
            (c) => c.categoryName === "jawOpen",
          )?.score ?? 0,
        hands: h.landmarks,
        faceMs: t1 - t0,
        handMs: performance.now() - t1,
      });
    }
  } catch (e) {
    self.postMessage({ error: String(e) });
  } finally {
    data.bitmap?.close();
  }
};
