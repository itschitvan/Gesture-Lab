// Rebuild from the upstream GLB named in credits.txt. Run in this directory.
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import {
  Group,
  Mesh,
  BufferGeometry,
  Float32BufferAttribute,
  Vector3,
} from "three";
import fs from "node:fs";
import { createHash } from "node:crypto";
globalThis.FileReader = class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer();
    this.onloadend();
  }
};
const data = fs.readFileSync(process.argv[2]);
if (
  createHash("sha256").update(data).digest("hex") !==
  "3b7e32b50a4960e64e21af9ff3de04ee5100135897aece41846c0dfad720cb36"
)
  throw Error("Unexpected source revision");
const { scene } = await new GLTFLoader()
  .setMeshoptDecoder(MeshoptDecoder)
  .parseAsync(Uint8Array.from(data).buffer, "");
scene.updateMatrixWorld();
const group = new Group();
group.userData.credit =
  "BodyParts3D, © The Database Center for Life Science licensed under CC Attribution-Share Alike 2.1 Japan. Adapted via organui/skeleton-3d. See credits.txt.";
for (const jaw of [false, true]) {
  const parts = [];
  for (const o of scene.children.slice(0, 22)) {
    if ((o.name === "mandible") !== jaw) continue;
    const a = o.geometry.attributes.position,
      pos = [];
    for (let i = 0; i < a.count; i++)
      pos.push(
        ...new Vector3()
          .fromBufferAttribute(a, i)
          .applyMatrix4(o.matrixWorld)
          .toArray(),
      );
    const g = new BufferGeometry();
    g.setAttribute("position", new Float32BufferAttribute(pos, 3));
    g.setIndex(o.geometry.index);
    g.computeVertexNormals();
    parts.push(g);
  }
  for (const side of [-1, 1])
    for (let i = 0; i < 6; i++) {
      const angle = side * (i + 0.5) * 0.262;
      const g = new RoundedBoxGeometry(
        i === 0 ? 0.018 : 0.016,
        jaw ? 0.026 : 0.029,
        0.017,
        2,
        0.006,
      );
      g.deleteAttribute("uv");
      g.setIndex(
        Array.from({ length: g.attributes.position.count }, (_, i) => i),
      );
      g.rotateY(angle);
      g.translate(
        0.069 * Math.sin(angle),
        jaw ? 1.609 : 1.636,
        (jaw ? 0.095 : 0.104) + 0.078 * Math.cos(angle),
      );
      parts.push(g);
    }
  const geometry = mergeGeometries(parts);
  geometry.translate(0, -1.769, -0.153);
  const obj = new Mesh(geometry);
  obj.name = jaw ? "Mandible" : "Cranium";
  group.add(obj);
}
fs.writeFileSync(
  "skull.glb",
  new Uint8Array(await new GLTFExporter().parseAsync(group, { binary: true })),
);
