import { defineConfig } from "vite";
import { resolve } from "node:path";
const base = process.env.LAB_BASE ?? "/Gesture-Lab/";
if (!/^\/(?:[\w-]+\/)*$/.test(base))
  throw Error("Use / or /project/ for LAB_BASE");
export default defineConfig(({ command, isPreview }) => ({
  root: "apps",
  publicDir: resolve(".generated"),
  base: command === "build" || isPreview ? base : "/",
  appType: "mpa",
  server: { fs: { allow: [process.cwd()] } },
  build: {
    outDir: resolve("dist"),
    emptyOutDir: true,
    rolldownOptions: {
      input: [
        "",
        "lyra/",
        "spectra/",
        "spectra/volume/",
        "prism/",
        "check/",
      ].map((path) => resolve("apps", path + "index.html")),
    },
  },
}));
