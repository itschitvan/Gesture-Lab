#version 300 es
precision highp float;
uniform sampler2D u_image;
uniform vec2 u_source;
uniform vec2 u_view;
uniform vec2 u_quad[4];
uniform int u_enabled;
uniform int u_preset;
uniform bool u_mirror;
uniform float u_strength;
uniform float u_clock;
in vec2 v_uv;
out vec4 outColor;
vec2 source_uv(vec2 p){
  float scale=max(u_view.x/u_source.x,u_view.y/u_source.y);
  vec2 uv=(p-0.5)*u_view/(scale*u_source)+0.5;
  if(u_mirror) uv.x=1.0-uv.x;
  return clamp(uv,vec2(.001),vec2(.999));
}
vec3 sample_at(vec2 p){return texture(u_image,source_uv(p)).rgb;}
float side(vec2 a,vec2 b,vec2 p){return (b.x-a.x)*(p.y-a.y)-(b.y-a.y)*(p.x-a.x);}
bool inside(vec2 p){
  for(int i=0;i<4;++i){if(side(u_quad[i],u_quad[(i+1)%4],p)<0.0)return false;}
  return true;
}
void main(){
  vec3 original=sample_at(v_uv);
  if(u_enabled==0 || !inside(v_uv)){outColor=vec4(original,1.0);return;}
  float k=clamp(u_strength,.12,1.0);
  vec2 center=(u_quad[0]+u_quad[1]+u_quad[2]+u_quad[3])/4.0;
  vec2 p=v_uv-center;
  vec3 result=original;
  if(u_preset==0){
    // Spectral separation: offset samples along display x, restricted to lens.
    vec2 d=vec2(.008+.035*k,.003*k);
    result=vec3(sample_at(v_uv+d).r,original.g,sample_at(v_uv-d).b);
    result=mix(result, result.bgr, .12*k);
  }else if(u_preset==1){
    // Liquid: real-time image displacement with no temporal feedback.
    float r=length(p*vec2(u_view.x/u_view.y,1.0));
    vec2 d=vec2(sin(p.y*33.0+u_clock*1.5),cos(r*42.0-u_clock*1.6))*.018*k;
    result=sample_at(center+p*(1.0-.4*k)+d);
  }else{
    // Posterized thermal palette, preserving local luminance structure.
    float l=dot(original,vec3(.2126,.7152,.0722));
    float t=floor(l*8.0)/7.0;
    vec3 lo=vec3(.08,.015,.19), mid=vec3(.15,.48,.95), hi=vec3(1.0,.46,.05);
    vec3 palette=t<.5?mix(lo,mid,t*2.0):mix(mid,hi,(t-.5)*2.0);
    result=mix(original,palette,.60+.38*k);
  }
  outColor=vec4(clamp(result,0.0,1.0),1.0);
}
