float luminance(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
float gray(vec2 p){return luminance(texture(cam,p).rgb);}
vec3 chroma(vec2 p){
 vec2 offset=direction*(.004+.023*strength);
 float y=gray(p);
 vec3 split=vec3(texture(cam,p+offset).r,texture(cam,p).g,texture(cam,p-offset).b);
 vec3 tint=.52+.48*cos(6.2831853*(y*.82+sin(angle)*.38+vec3(.17,.50,.81)));
 vec3 vivid=(split-luminance(split))*(1.6+strength)+tint*(.42+1.1*y)+.15*y;
 return clamp(mix(split,vivid,.56+.36*strength),0.,1.);
}
vec3 contour(vec2 p){
 vec2 d=1.25/vec2(textureSize(cam,0));
 vec2 x=vec2(d.x,0.),y=vec2(0.,d.y);
 float a=gray(p-x-y), b=gray(p-y), c=gray(p+x-y);
 float e=gray(p-x), f=gray(p+x);
 float g=gray(p-x+y), h=gray(p+y), i=gray(p+x+y);
 vec2 grad=vec2(c+2.*f+i-a-2.*e-g,g+2.*h+i-a-2.*b-c);
 float mag=length(grad);
 float low=mix(.23,.045,strength);
 float edge=smoothstep(low*.38,low*2.,mag);
 vec3 ink=mix(vec3(.04,.81,1.),vec3(1.,.19,.59),.5+.5*sin(4.*gray(p)+angle));
 ink=mix(ink,vec3(1.,.98,.88),smoothstep(.55,1.6,mag));
 if(light)return mix(vec3(.97,.95,.89),ink*.34,edge);
 return mix(vec3(.025,.019,.07)+.08*gray(p),ink,edge);
}
vec3 thermal(vec2 p){
 float v=clamp((gray(p)-.45)*(.8+.8*strength)+.47,0.,1.);
 const vec3 palette[7]=vec3[7](vec3(.025,.008,.10),vec3(.31,.02,.63),vec3(.04,.22,1.),vec3(.05,.96,.92),vec3(1.,.95,.13),vec3(1.,.15,.028),vec3(1.,.95,.83));
 float f=v*6.;
 int n=min(5,int(f));
 return mix(palette[n],palette[n+1],smoothstep(0.,1.,f-float(n)));
}
