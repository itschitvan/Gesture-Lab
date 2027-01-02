import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { softwareRenderer } from "./software.ts";
import type { Rect } from "../geometry.ts";
import { limit, type XYZ } from "./scanner.ts";
import { silhouette } from "./occlusion.ts";
import type { Head } from "./pose.ts";
export { headPose, type Head } from "./pose.ts";
// One screen-space union shared by the skull, mandible and both hands.
// The depth mask writes no color and does not require a separate clip.
function aperture() {
  return {
    regionCount: { value: -1 },
    regions: { value: Array.from({ length: limit }, () => new T.Vector4()) },
    viewportScale: { value: new T.Vector3() },
  };
}
type Aperture = ReturnType<typeof aperture>;
function material(mask: Aperture) {
  return new T.ShaderMaterial({
    uniforms: {
      ...mask,
      power: { value: 1 },
      lens: { value: new T.Vector3() },
    },
    vertexShader: `varying vec3 n;
  uniform vec3 lens;
  void main(){
    n=normalMatrix*normal;
    vec4 world=modelMatrix*vec4(position,1.);
    // Apply pinhole projection only to the metric skull. Hand observations
    // are already in image space and must never be projected twice.
    if(lens.z>0.)world.xy=lens.xy+(world.xy-lens.xy)/max(.35,1.-world.z/lens.z);
    gl_Position=projectionMatrix*viewMatrix*world;
  }`,
    fragmentShader: `
  varying vec3 n;
  uniform float power;
  uniform int regionCount;
  uniform vec4 regions[${limit}];
  uniform vec3 viewportScale;
  void main(){
    if(regionCount>=0){
      vec2 p=vec2(gl_FragCoord.x,viewportScale.z-gl_FragCoord.y)*viewportScale.xy;
      bool covered=false;
      for(int i=0;i<${limit};++i){
        if(i>=regionCount) break;
        vec4 bounds=regions[i];
        if(all(greaterThanEqual(p,bounds.xy)) && all(lessThan(p,bounds.zw))){
          covered=true;
          break;
        }
      }
      if(!covered) discard;
    }
    vec3 N=normalize(n);
    float rim=pow(max(0.,1.-abs(N.z)),1.65);
    float diffuse=max(dot(N,normalize(vec3(-.48,.83,.3))),0.);
    float grain=fract(sin(dot(floor(gl_FragCoord.xy),vec2(17.13,35.08)))*12743.87);
    float v=(.113+.32*diffuse+1.15*rim+.035*grain+.06*pow(diffuse,5.))*power;
    vec3 c=mix(vec3(.63,.56,.91),vec3(.99,.975,1.),smoothstep(.15,.83,v));
    vec3 bone=regionCount<0 ? c*v : c*min(1.,.115+v*1.04);
    gl_FragColor=vec4(bone,1.);
  }`,
  });
}
const Y = new T.Vector3(0, 1, 0);
const profile = [
  [0.08, 0],
  [0.72, 0.03],
  [1, 0.085],
  [0.97, 0.14],
  [0.69, 0.22],
  [0.53, 0.45],
  [0.55, 0.65],
  [0.7, 0.78],
  [1.04, 0.87],
  [1, 0.94],
  [0.68, 0.98],
  [0.15, 1],
];
const phalanx = new T.LatheGeometry(
  profile.map(([x, y]) => new T.Vector2(x, y)),
  16,
);
const carpal = new T.IcosahedronGeometry(1, 2);
const tipGeometry = new T.LatheGeometry(
  [
    [0.18, 0],
    [0.81, 0.02],
    [1, 0.1],
    [0.72, 0.23],
    [0.54, 0.48],
    [0.7, 0.72],
    [0.84, 0.85],
    [0.67, 0.94],
    [0.1, 1],
  ].map(([x, y]) => new T.Vector2(x, y)),
  16,
);
const wrist: [number, number][] = [
  [-0.27, 0.09],
  [-0.055, 0.08],
  [0.162, 0.1],
  [0.316, 0.19],
  [-0.338, 0.274],
  [-0.14, 0.292],
  [0.064, 0.303],
  [0.25, 0.343],
];
function hand(scene: T.Scene, aperture: Aperture) {
  const mat = material(aperture),
    group = new T.Group();
  scene.add(group);
  const mask = silhouette(scene);
  const bones = Array.from(
    { length: 20 },
    (_, i) => new T.Mesh(i % 4 === 3 ? tipGeometry : phalanx, mat),
  );
  const joints = wrist.map(() => new T.Mesh(carpal, mat));
  group.add(...bones, ...joints);
  function pose(points: XYZ[], alpha: number) {
    group.visible = alpha > 0 && points.length === 21;
    mask.update(points, group.visible && alpha > 0.48);
    if (!group.visible) return;
    mat.uniforms.power!.value = alpha * 1.15;
    const p = points.map(
      (v) =>
        new T.Vector3(v.x, -v.y, 1300 + Math.max(-680, Math.min(680, v.z))),
    );
    const across = p[17]!.clone().sub(p[5]!),
      along = p[9]!.clone().sub(p[0]!);
    const size = Math.max(across.length(), along.length() * 0.86);
    const X = across.clone().normalize(),
      Z = X.clone().cross(along).normalize();
    const basis = new T.Matrix4().makeBasis(X, Z.clone().cross(X), Z);
    joints.forEach((o, i) => {
      const [x, y] = wrist[i]!;
      o.position
        .copy(p[0]!)
        .addScaledVector(along, y)
        .addScaledVector(across, x);
      o.scale.set(
        size * (i === 3 ? 0.079 : 0.113),
        size * (i === 6 ? 0.136 : 0.102),
        size * 0.088,
      );
      o.quaternion.setFromRotationMatrix(basis);
    });
    bones.forEach((b, k) => {
      const i = k + 1,
        seg = k % 4,
        finger = Math.floor(k / 4);
      const a = seg
        ? p[k]!.clone()
        : p[0]!.clone().lerp(p[i]!, finger === 0 ? 0.24 : 0.305);
      const delta = p[i]!.clone().sub(a);
      const radius =
        size *
        [0.091, 0.08, 0.068, 0.055][seg]! *
        [1.16, 1, 1.05, 0.95, 0.81][finger]!;
      b.position.copy(a).addScaledVector(delta, -0.019);
      b.scale.set(radius, delta.length() * 1.038, radius * 0.89);
      b.quaternion.setFromUnitVectors(Y, delta.normalize());
    });
  }
  return { pose, mat, mask };
}
export async function createScene(canvas: HTMLCanvasElement) {
  const source = await new GLTFLoader()
    .loadAsync(new URL("./skull.glb", import.meta.url).href)
    .catch(() => {
      throw Error("Skull mesh failed to load. Check the GLB asset and reload.");
    });
  const mask = aperture();
  const context = canvas.getContext("webgl2", { alpha: true, antialias: true });
  const renderer = context
    ? new T.WebGLRenderer({ canvas, context, alpha: true, antialias: true })
    : null;
  if (renderer)
    renderer.debug.onShaderError = () => {
      throw Error(
        "WebGL could not compile the anatomy shaders. Enable graphics acceleration and reload.",
      );
    };
  const software = renderer ? null : softwareRenderer(canvas);
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(0, 1, 0, -1, 1, 6000);
  camera.position.z = 3000;
  const skull = new T.Group(),
    hinge = new T.Group(),
    mat = material(mask);
  const cranium = source.scene.getObjectByName("Cranium") as T.Mesh,
    jaw = source.scene.getObjectByName("Mandible") as T.Mesh;
  if (
    ![cranium, jaw].every(
      (m) =>
        m?.isMesh &&
        m.geometry.getAttribute("position")?.count &&
        m.geometry.hasAttribute("normal"),
    )
  )
    throw Error(
      "Skull mesh is incomplete. Check the cranium and jaw GLB and reload.",
    );
  cranium.material = jaw.material = mat;
  cranium.frustumCulled = jaw.frustumCulled = false;
  hinge.position.set(0, -0.036, -0.165);
  jaw.position.copy(hinge.position).negate();
  hinge.add(jaw);
  skull.add(cranium, hinge);
  scene.add(skull);
  const hands = [hand(scene, mask), hand(scene, mask)];
  function resize(w: number, h: number, ratio: number) {
    renderer?.setPixelRatio(ratio);
    renderer?.setSize(w, h, false);
    software?.resize(w, h);
    mask.viewportScale.value.set(
      w / canvas.width,
      h / canvas.height,
      canvas.height,
    );
    camera.right = w;
    camera.bottom = -h;
    camera.updateProjectionMatrix();
  }
  function render(
    head: Head | undefined,
    alpha: number,
    palms: { p: XYZ[]; alpha: number }[],
    rects?: Rect[],
  ) {
    mask.regionCount.value = rects?.length ?? -1;
    // At fractional scale a boundary can bisect a physical pixel. Keep
    // one filter footprint inside the bracket when Chromium resamples the
    // framebuffer, otherwise highlights can bleed into the preceding row.
    const inset =
      devicePixelRatio === 1 ? 0 : Math.max(1, 1 / devicePixelRatio);
    rects?.forEach((r, i) => {
      const x = Math.round(r.x),
        y = Math.round(r.y);
      mask.regions.value[i]!.set(
        x + inset,
        y + inset,
        x + Math.round(r.w) - inset,
        y + Math.round(r.h) - inset,
      );
    });
    skull.visible = !!head && alpha > 0;
    if (head) {
      skull.position.set(head.x, -head.y, 0);
      skull.quaternion.copy(head.q);
      skull.scale.set(head.scale, head.heightScale ?? head.scale, head.scale);
      mat.uniforms.lens!.value.set(
        head.cx ?? 0,
        -(head.cy ?? 0),
        head.focal ?? 0,
      );
      hinge.rotation.x = 0.34 * head.jaw;
      mat.uniforms.power!.value = alpha;
    }
    hands.forEach((h, i) => h.pose(palms[i]?.p ?? [], palms[i]?.alpha ?? 0));
    renderer?.render(scene, camera);
    software?.render(scene);
  }
  function dispose() {
    scene.traverse((o) => {
      if (o instanceof T.Mesh) o.geometry.dispose();
    });
    mat.dispose();
    hands.forEach((h) => {
      h.mat.dispose();
      h.mask.dispose();
    });
    renderer?.dispose();
  }
  return { resize, render, dispose, accelerated: !!renderer };
}
const sample: [number, number][] = [
  [0, 0],
  [-0.45, -0.34],
  [-0.79, -0.64],
  [-1.04, -0.97],
  [-1.19, -1.24],
  [-0.49, -1.12],
  [-0.61, -1.69],
  [-0.66, -2.03],
  [-0.69, -2.34],
  [-0.14, -1.22],
  [-0.18, -1.87],
  [-0.17, -2.28],
  [-0.15, -2.6],
  [0.22, -1.15],
  [0.29, -1.73],
  [0.35, -2.09],
  [0.39, -2.37],
  [0.53, -1],
  [0.72, -1.4],
  [0.83, -1.66],
  [0.95, -1.89],
];
export function demo(w: number, h: number, t: number, home: boolean) {
  const portrait = w < h * 0.97,
    size = home
      ? Math.min(h * (portrait ? 0.34 : 0.585), w * (portrait ? 0.66 : 0.44))
      : Math.min(h * 0.49, w * 0.43);
  const x =
    w * (home ? (portrait ? 0.5 : 0.723) : 0.44) +
    Math.sin(t * 0.67) * size * (home ? 0.015 : 0.1);
  const y = h * (home ? (portrait ? 0.277 : 0.5) : 0.47);
  const rot = home
    ? -0.48 + Math.sin(t * 0.6) * 0.22
    : 0.46 * Math.sin(t * 0.8);
  const head = {
    x: x + (home ? size * 0.31 * Math.sin(rot) : 0),
    y,
    scale: size / 0.506,
    q: new T.Quaternion().setFromEuler(
      new T.Euler(0.06 * Math.sin(t), rot, 0.04 * Math.cos(t * 0.9)),
    ),
    jaw: home ? 0.025 : 0.52 * Math.pow(Math.max(0, Math.sin(t * 1.8)), 3),
  };
  const p = sample.map(([a, b], i) => {
    const curl = Math.max(
      0,
      Math.sin(t * 1.5 + Math.floor((i - 1) / 4) * 0.35),
    );
    const bend = i > 4 ? (((i - 1) % 4) / 3) * curl : 0;
    return {
      x: w * 0.66 + size * (a * 0.27 + 0.27 * Math.sin(t * 0.77)),
      y: h * 0.685 + size * (b * 0.27 + bend * 0.21),
      z: size * 0.24 * bend,
    };
  });
  return { head, p };
}
