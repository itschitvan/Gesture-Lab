import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile, copyFile, rename } from "node:fs/promises";
const pins = {
  hand: "fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1",
  face: "64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff",
};
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const root = ".generated";
const sdk = "node_modules/@mediapipe/tasks-vision";
await mkdir(root + "/wasm", { recursive: true });
await mkdir(root + "/models", { recursive: true });
for (const ext of ["js", "wasm"]) {
  const file = "/wasm/vision_wasm_internal." + ext;
  await copyFile(sdk + file, root + file);
}
for (const name of ["LICENSE", "NOTICE"])
  await copyFile(sdk + "/" + name, root + "/wasm/" + name + ".txt");
for (const [key, pin] of Object.entries(pins)) {
  const file = root + "/models/" + key + ".task";
  const current = await readFile(file).catch((e) => {
    if (e.code !== "ENOENT") throw e;
  });
  if (current && sha(current) === pin) continue;
  const task = key + "_landmarker";
  const url =
    "https://storage.googleapis.com/mediapipe-models/" +
    task +
    "/" +
    task +
    "/float16/1/" +
    task +
    ".task";
  console.log("Getting", url);
  const response = await fetch(url, { signal: AbortSignal.timeout(90000) });
  if (!response.ok)
    throw Error("Model request failed " + response.status + " " + url);
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (sha(bytes) !== pin)
    throw Error(
      "Unexpected SHA-256 for " +
        url +
        ". Verify upstream before changing pins.",
    );
  const tmp = file + "." + process.pid + ".tmp";
  await writeFile(tmp, bytes);
  await rename(tmp, file);
}
console.log("Local vision assets verified.");
