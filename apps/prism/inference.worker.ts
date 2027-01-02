import { detector } from "./detector.ts";
// URL workers do not inherit the document's connect-src policy. Prevent the
// SDK's periodic diagnostics POST. Only allow loading same-origin assets.
const localFetch = self.fetch.bind(self);
self.fetch = (resource, init) => {
  const url = new URL(
    resource instanceof Request ? resource.url : String(resource),
    location.href,
  );
  if (url.origin !== location.origin)
    return Promise.reject(new TypeError("PRISM requires local assets"));
  return localFetch(resource, {
    ...init,
    mode: "same-origin",
    redirect: "error",
  });
};
let model: Awaited<ReturnType<typeof detector>>;
self.onmessage = async ({ data }) => {
  const image: ImageBitmap | undefined = data.image;
  try {
    if (image) {
      const result = model.detect(image, data.time);
      self.postMessage({ ...result, image }, { transfer: [image] });
    } else {
      model = await detector(data.base);
      self.postMessage({ ready: true });
    }
  } catch (error) {
    image?.close();
    self.postMessage({ error: String(error) });
  }
};
