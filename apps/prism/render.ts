import effects from "./effects.glsl?raw";
import { surface, type Point } from "./geometry.ts";
const vert = `#version 300 es
layout(location=0) in vec4 data;
out vec2 screen;
out vec2 uv;
void main(){
 screen=data.xy;
 uv=data.zw;
 gl_Position=vec4(screen*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);
}`;
const frag = `#version 300 es
precision highp float;
in vec2 screen;
in vec2 uv;
uniform sampler2D cam;
uniform vec2 scale,center,direction;
uniform vec3 weights;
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
 color=vec4(fx,opacity);
}`;
export type Frame = {
  points: readonly Point[];
  weights: number[];
  opacity: number;
  angle: number;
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
  return {
    backend: "WebGL 2",
    upload(source: TexImageSource) {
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
      gl.uniform1i(u.base, 1);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      const mesh = surface(f.points);
      if (mesh.vertices.length && f.opacity > 0) {
        mesh.vertices.forEach(({ x, y, u, v }, i) => {
          data[i * 4] = x;
          data[i * 4 + 1] = y;
          data[i * 4 + 2] = u;
          data[i * 4 + 3] = v;
        });
        gl.bufferSubData(gl.ARRAY_BUFFER, 48, data);
        gl.uniform1i(u.base, 0);
        gl.uniform1i(u.light, +f.light);
        gl.uniform1f(u.opacity, f.opacity * Math.min(1, mesh.area / 0.0018));
        gl.uniform1f(u.strength, f.strength);
        gl.uniform1f(u.angle, f.angle);
        gl.uniform1f(u.stretch, f.stretch);
        gl.uniform3fv(u.weights, f.weights);
        gl.uniform2f(u.direction, Math.cos(f.angle), Math.sin(f.angle));
        gl.drawArrays(gl.TRIANGLES, 3, 6);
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
