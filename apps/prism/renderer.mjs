import fragment from "./lens.frag?raw";
const vertex=`#version 300 es
precision highp float;
const vec2 P[3]=vec2[](vec2(-1.,-1.),vec2(3.,-1.),vec2(-1.,3.));
out vec2 v_uv;
void main(){vec2 p=P[gl_VertexID];gl_Position=vec4(p,0.,1.);v_uv=vec2((p.x+1.)*.5,(1.-p.y)*.5);}`;
export function createRenderer(canvas){
  const gl=canvas.getContext("webgl2",{alpha:false,antialias:false});
  if(!gl)throw new Error("WebGL2 is unavailable. Try a current browser with hardware acceleration enabled.");
  const compile=(type,text)=>{
    const shader=gl.createShader(type);
    gl.shaderSource(shader,text);gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)){
      const msg=gl.getShaderInfoLog(shader);gl.deleteShader(shader);throw new Error(msg);
    }
    return shader;
  };
  const vs=compile(gl.VERTEX_SHADER,vertex), fs=compile(gl.FRAGMENT_SHADER,fragment);
  const program=gl.createProgram();gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program);
  gl.deleteShader(vs);gl.deleteShader(fs);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(program));
  const vao=gl.createVertexArray(), texture=gl.createTexture();
  gl.bindVertexArray(vao);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,texture);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);
  const loc=name=>gl.getUniformLocation(program,name);
  const u=Object.fromEntries(["image","source","view","quad[0]","enabled","preset","mirror","strength","clock"].map(name=>[name,loc("u_"+name)]));
  gl.useProgram(program); gl.uniform1i(u.image,0);
  let width=0,height=0,uploaded=false,disposed=false;
  const vertexData=new Float32Array(8);
  return{
    render(source,size,quad,options){
      if(disposed || gl.isContextLost())return;
      const dpr=Math.min(window.devicePixelRatio||1,1.75);
      const w=Math.max(1,Math.round(canvas.clientWidth*dpr)),h=Math.max(1,Math.round(canvas.clientHeight*dpr));
      if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
      // Allocate only when source dimensions change, upload fresh pixels in-place.
      if(options.fresh||!uploaded||width!==size.width||height!==size.height){
        gl.bindTexture(gl.TEXTURE_2D,texture);
        if(width!==size.width||height!==size.height||!uploaded){
          gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source);
          width=size.width;height=size.height;uploaded=true;
        }else gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,gl.RGBA,gl.UNSIGNED_BYTE,source);
      }
      gl.viewport(0,0,w,h);gl.useProgram(program);gl.bindVertexArray(vao);
      gl.uniform2f(u.source,width,height);gl.uniform2f(u.view,w,h);
      gl.uniform1i(u.enabled,quad?1:0);gl.uniform1i(u.preset,options.preset);
      gl.uniform1i(u.mirror,options.mirror?1:0);gl.uniform1f(u.strength,options.strength);gl.uniform1f(u.clock,options.time/1000);
      if(quad){for(let i=0;i<4;i++){vertexData[2*i]=quad[i].x;vertexData[2*i+1]=quad[i].y;}gl.uniform2fv(u["quad[0]"],vertexData);}
      gl.drawArrays(gl.TRIANGLES,0,3);
    },
    clear(){if(!disposed&&!gl.isContextLost()){gl.clearColor(.02,.025,.035,1);gl.clear(gl.COLOR_BUFFER_BIT);}},
    dispose(){if(disposed)return;disposed=true;gl.deleteVertexArray(vao);gl.deleteTexture(texture);gl.deleteProgram(program);}
  };
}
