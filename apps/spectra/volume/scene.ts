import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { softwareRenderer } from "./software.ts";
import { dist, type XYZ } from "./scanner.ts";

export type Head = {
  x: number;
  y: number;
  scale: number;
  q: T.Quaternion;
  jaw: number;
};
export function headPose(face: XYZ[], matrix: number[], jaw: number) {
  const mid = (a: number, b: number) => ({
    x: (face[a]!.x + face[b]!.x) / 2,
    y: (face[a]!.y + face[b]!.y) / 2,
  });
  const l = mid(33, 133),
    r = mid(362, 263);
  const q = new T.Quaternion()
    .setFromRotationMatrix(
      new T.Matrix4().extractRotation(new T.Matrix4().fromArray(matrix)),
    )
    .normalize();
  q.y *= -1;
  q.z *= -1;
  const axis = new T.Vector3(1, 0, 0).applyQuaternion(q);
  const scale =
    dist(l, r) / (0.157 * Math.max(0.6, Math.hypot(axis.x, axis.y)));
  const x = (l.x + r.x) / 2,
    y = (l.y + r.y) / 2;
  const chin = new T.Vector3(0, -0.222, 0.014)
    .applyQuaternion(q)
    .multiplyScalar(scale);
  return {
    x,
    y,
    scale,
    q,
    jaw,
    residual: dist({ x: x + chin.x, y: y - chin.y }, face[152]!),
  };
}
function material() {
  return new T.ShaderMaterial({
    uniforms: { power: { value: 1 } },
    vertexShader: `varying vec3 n;
  void main(){n=normalMatrix*normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `
  varying vec3 n;
  uniform float power;
  void main(){
    vec3 N=normalize(n);
    float rim=pow(max(0.,1.-abs(N.z)),2.);
    float diffuse=max(dot(N,normalize(vec3(-.48,.83,.3))),0.);
    float grain=fract(sin(dot(floor(gl_FragCoord.xy),vec2(17.13,35.08)))*12743.87);
    float v=(.125+.37*diffuse+.93*rim+.043*grain)*power;
    vec3 c=mix(vec3(.55,.49,.84),vec3(.92,.96,1.),smoothstep(.15,.83,v));
    gl_FragColor=vec4(c*v,1.);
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
const wrist: [number, number][] = [
  [-0.29, 0.18],
  [-0.06, 0.17],
  [0.19, 0.19],
  [0.32, 0.27],
  [-0.39, 0.3],
  [-0.19, 0.34],
  [0.03, 0.34],
  [0.21, 0.36],
];
function hand(scene: T.Scene) {
  const mat = material(),
    group = new T.Group();
  scene.add(group);
  const bones = Array.from({ length: 20 }, () => new T.Mesh(phalanx, mat));
  const joints = wrist.map(() => new T.Mesh(carpal, mat));
  group.add(...bones, ...joints);
  function pose(points: XYZ[], alpha: number) {
    group.visible = alpha > 0 && points.length === 21;
    if (!group.visible) return;
    mat.uniforms.power!.value = alpha * 1.15;
    const p = points.map((v) => new T.Vector3(v.x, -v.y, v.z + 550));
    const across = p[17]!.clone().sub(p[5]!),
      along = p[9]!.clone().sub(p[0]!);
    const size = Math.max(across.length(), along.length() * 0.86);
    joints.forEach((o, i) => {
      const [x, y] = wrist[i]!;
      o.position
        .copy(p[0]!)
        .addScaledVector(along, y)
        .addScaledVector(across, x);
      o.scale.set(size * 0.105, size * 0.092, size * 0.082);
      o.quaternion.setFromUnitVectors(Y, along.clone().normalize());
    });
    bones.forEach((b, k) => {
      const i = k + 1,
        seg = k % 4,
        finger = Math.floor(k / 4);
      const a = seg
        ? p[k]!.clone()
        : p[0]!.clone().lerp(p[i]!, finger === 0 ? 0.41 : 0.34);
      const delta = p[i]!.clone().sub(a);
      const radius =
        size *
        [0.091, 0.08, 0.068, 0.055][seg]! *
        (finger === 4 ? 0.8 : finger === 0 ? 1.13 : 1);
      b.position.copy(a).addScaledVector(delta, 0.012);
      b.scale.set(radius, delta.length() * 0.976, radius * 0.89);
      b.quaternion.setFromUnitVectors(Y, delta.normalize());
    });
  }
  return { pose, mat };
}
export async function createScene(canvas: HTMLCanvasElement) {
  const source = await new GLTFLoader().loadAsync(
    new URL("./skull.glb", import.meta.url).href,
  );
  const context = canvas.getContext("webgl2", { alpha: true, antialias: true });
  const renderer = context
    ? new T.WebGLRenderer({ canvas, context, alpha: true, antialias: true })
    : null;
  const software = renderer ? null : softwareRenderer(canvas);
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(0, 1, 0, -1, 1, 6000);
  camera.position.z = 3000;
  const skull = new T.Group(),
    hinge = new T.Group(),
    mat = material();
  const cranium = source.scene.getObjectByName("Cranium") as T.Mesh,
    jaw = source.scene.getObjectByName("Mandible") as T.Mesh;
  cranium.material = jaw.material = mat;
  hinge.position.set(0, -0.036, -0.165);
  jaw.position.copy(hinge.position).negate();
  hinge.add(jaw);
  skull.add(cranium, hinge);
  scene.add(skull);
  const hands = [hand(scene), hand(scene)];
  function resize(w: number, h: number, ratio: number) {
    renderer?.setPixelRatio(ratio);
    renderer?.setSize(w, h, false);
    software?.resize(w, h);
    camera.right = w;
    camera.bottom = -h;
    camera.updateProjectionMatrix();
  }
  function render(
    head: Head | undefined,
    alpha: number,
    palms: { p: XYZ[]; alpha: number }[],
  ) {
    skull.visible = !!head && alpha > 0;
    if (head) {
      skull.position.set(head.x, -head.y, 0);
      skull.quaternion.copy(head.q);
      skull.scale.setScalar(head.scale);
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
    hands.forEach((h) => h.mat.dispose());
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
