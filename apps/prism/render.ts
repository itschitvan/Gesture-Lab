import effects from "./effects.glsl?raw";
import { surface, type Point } from "./geometry.ts";
const vert = `#version 300 es
layout(location=0) in vec4 data;
uniform bool grid;
uniform vec2 corners[4];
out vec2 screen;
out vec2 uv;
void main(){
 screen=data.xy;
 uv=data.zw;
 if(grid){
   const int offsets[6]=int[6](0,1,18,0,18,17);
   int cell=gl_VertexID/6;
   int vertex=cell/16*17+cell%16+offsets[gl_VertexID%6];
   uv=vec2(vertex%17,vertex/17)/16.;
   screen=mix(mix(corners[1],corners[2],uv.x),mix(corners[0],corners[3],uv.x),uv.y);
 }
 gl_Position=vec4(screen*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);
}`;
const frag = `#version 300 es
precision highp float;
in vec2 screen;
in vec2 uv;
uniform sampler2D cam;
uniform vec2 scale,center,direction;
uniform vec3 weights,extra,gesture;
uniform float clock;
uniform bool light,baseLayer;
uniform float strength,angle,opacity,stretch;
out vec4 color;
${effects}
void main(){
 vec2 pixel=(screen-center)*scale+.5;
 vec3 src=texture(cam,pixel).rgb;
 if(baseLayer){
   float border=min(min(pixel.x,pixel.y),min(1.-pixel.x,1.-pixel.y));
   color=vec4(scale.x>0.?src*smoothstep(0.,.085,border):src,1.);
   return;
 }
 vec2 p=mix(pixel,.5+(uv-.5)*vec2(scale.x<0.?-.68:.68,.68),stretch);
 vec3 fx=vec3(0.);
 if(weights.x>.0001)fx+=weights.x*chroma(p);
 if(weights.y>.0001)fx+=weights.y*contour(p);
 if(weights.z>.0001)fx+=weights.z*thermal(p);
 if(extra.x>.0001)fx+=extra.x*liquid(p);
 if(extra.y>.0001)fx+=extra.y*foil(p);
 if(extra.z>.0001)fx+=extra.z*echo(p);
 color=vec4(fx,opacity);
}`;
export type Frame = {
  points: readonly Point[];
  weights: number[];
  opacity: number;
  angle: number;
  clock: number;
  span: number;
  motion: number;
  depth: number;
  strength: number;
  light: boolean;
  stretch: number;
  center: Point;
  scale: Point;
};
export function renderer(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext("webgl2", {
    alpha: false,
    antialias: true,
    depth: false,
    powerPreference: "high-performance",
  });
  if (!gl)
    throw Error(
      "WebGL 2 is unavailable. Enable graphics acceleration in Chrome or Edge, then reload.",
    );
  const program = gl.createProgram()!;
  for (const [type, code] of [
    [gl.VERTEX_SHADER, vert],
    [gl.FRAGMENT_SHADER, frag],
  ] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, code);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
      throw Error(gl.getShaderInfoLog(shader) ?? "Shader unavailable");
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS))
    throw Error(gl.getProgramInfoLog(program) ?? "WebGL program unavailable");
  gl.useProgram(program);
  const loc = (key: string) => gl.getUniformLocation(program, key);
  const u = {
    grid: loc("grid"),
    corners: loc("corners[0]"),
    extra: loc("extra"),
    gesture: loc("gesture"),
    clock: loc("clock"),
    scale: loc("scale"),
    center: loc("center"),
    direction: loc("direction"),
    weights: loc("weights"),
    light: loc("light"),
    base: loc("baseLayer"),
    opacity: loc("opacity"),
    angle: loc("angle"),
    strength: loc("strength"),
    stretch: loc("stretch"),
  };
  const buffer = gl.createBuffer(),
    tex = gl.createTexture();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, 36 * 4, gl.DYNAMIC_DRAW);
  gl.bufferSubData(
    gl.ARRAY_BUFFER,
    0,
    new Float32Array([0, 0, 0, 0, 2, 0, 0, 0, 0, 2, 0, 0]),
  );
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 16, 0);
  gl.bindTexture(gl.TEXTURE_2D, tex);
  for (const key of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
    gl.texParameteri(gl.TEXTURE_2D, key, gl.CLAMP_TO_EDGE);
  for (const key of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
    gl.texParameteri(gl.TEXTURE_2D, key, gl.LINEAR);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  const data = new Float32Array(24);
  const corners = new Float32Array(8);
  let width = 0,
    height = 0,
    lastPoints: readonly Point[] = [];
  let mesh = surface(lastPoints);
  return {
    backend: "WebGL 2",
    upload(source: HTMLImageElement | ImageBitmap) {
      const w =
        source instanceof HTMLImageElement ? source.naturalWidth : source.width;
      const h =
        source instanceof HTMLImageElement
          ? source.naturalHeight
          : source.height;
      if (w === width && h === height) {
        gl.texSubImage2D(
          gl.TEXTURE_2D,
          0,
          0,
          0,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          source,
        );
        return;
      }
      width = w;
      height = h;
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        source,
      );
    },
    draw(f: Frame) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(u.scale, f.scale.x, f.scale.y);
      gl.uniform2f(u.center, f.center.x, f.center.y);
      gl.uniform1i(u.grid, 0);
      gl.uniform1i(u.base, 1);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (lastPoints !== f.points) {
        mesh = surface(f.points);
        lastPoints = f.points;
      }
      if (mesh.vertices.length && f.opacity > 0) {
        const grid = mesh.kind === "quad" && mesh.area > 0.001;
        if (grid) {
          for (let j = 0; j < 4; j++) {
            corners[2 * j] = f.points[j]!.x;
            corners[2 * j + 1] = f.points[j]!.y;
          }
          gl.uniform1i(u.grid, 1);
          gl.uniform2fv(u.corners, corners);
          // The procedural grid uses gl_VertexID instead of the triangle buffer.
          gl.disableVertexAttribArray(0);
        } else {
          mesh.vertices.forEach(({ x, y, u, v }, i) => {
            data[i * 4] = x;
            data[i * 4 + 1] = y;
            data[i * 4 + 2] = u;
            data[i * 4 + 3] = v;
          });
          gl.bufferSubData(gl.ARRAY_BUFFER, 48, data);
        }
        gl.uniform1i(u.base, 0);
        gl.uniform1i(u.light, +f.light);
        gl.uniform1f(u.opacity, f.opacity * Math.min(1, mesh.area / 0.0018));
        gl.uniform1f(u.strength, f.strength);
        gl.uniform1f(u.angle, f.angle);
        gl.uniform1f(u.stretch, f.stretch);
        gl.uniform3f(u.weights, f.weights[0]!, f.weights[1]!, f.weights[2]!);
        gl.uniform3f(u.extra, f.weights[3]!, f.weights[4]!, f.weights[5]!);
        gl.uniform1f(u.clock, f.clock);
        gl.uniform3f(u.gesture, f.span, f.motion, f.depth);
        gl.uniform2f(u.direction, Math.cos(f.angle), Math.sin(f.angle));
        if (grid) {
          gl.drawArrays(gl.TRIANGLES, 0, 16 * 16 * 6);
          gl.enableVertexAttribArray(0);
        } else gl.drawArrays(gl.TRIANGLES, 3, 6);
      }
      return mesh.kind;
    },
    close() {
      gl.deleteBuffer(buffer);
      gl.deleteTexture(tex);
      gl.deleteProgram(program);
    },
  };
}
