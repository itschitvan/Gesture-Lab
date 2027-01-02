float luminance(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
float gray(vec2 p){return luminance(texture(cam,p).rgb);}
vec3 chroma(vec2 p){
 vec2 offset=direction*(.002+.005*strength+.012*gesture.y);
 float y=gray(p);
 vec2 texel=2./vec2(textureSize(cam,0));
 vec2 grad=vec2(gray(p+vec2(texel.x,0.))-gray(p-vec2(texel.x,0.)),
                gray(p+vec2(0.,texel.y))-gray(p-vec2(0.,texel.y)));
 float edge=smoothstep(.042,.23,length(grad));
 vec3 split=vec3(texture(cam,p+offset).r,texture(cam,p).g,texture(cam,p-offset).b);
 float tone=sqrt(max(y,0.));
 float band=mix(tone,floor(tone*10.)*.1,.5);
 float phase=band*1.55+dot(uv,vec2(.24,.12))+.18*sin(angle)+.16*gesture.x
    +.1*gesture.z+.07*sin(clock*.86+uv.y*5.);
 vec3 dye=.5+.5*cos(6.2831853*(phase+vec3(.19,.52,.85)));
 vec3 printColor=mix(vec3(.025,.008,.085),dye*(.72+tone*.68),smoothstep(.07,.29,tone));
 return clamp(printColor+(split-luminance(split))*.75+.35*edge+.17*y,0.,1.);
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
float envelope(){
 vec2 a=clamp(uv,0.,1.);
 return 16.*a.x*a.y*(1.-a.x)*(1.-a.y);
}
vec3 liquid(vec2 p){
 float wave=sin(uv.y*12.+clock*1.65+sin(uv.x*8.-clock));
 vec2 bend=vec2(wave,cos(uv.x*15.-clock*1.22+wave));
 vec2 d=envelope()*(.013+.036*strength+.027*gesture.y)*bend;
 vec3 glass=vec3(texture(cam,p+d*1.13).r,texture(cam,p+d).g,texture(cam,p+.87*d).b);
 float shine=pow(max(0.,dot(bend,vec2(.5))),8.);
 return glass*vec3(.98,1.08,1.15)+envelope()*shine*vec3(.5,.82,1.);
}
vec3 foil(vec2 p){
 float y=gray(p);
 float phase=dot(uv,direction)*(.7+gesture.x)+.6*sin(5.*uv.y+clock*.72)+y*1.28+gesture.z;
 vec3 sheen=.5+.5*cos(6.28318*(phase+vec3(0.,.32,.63)));
 float fringes=.82+.18*cos(phase*48.+clock*3.);
 return (.28+.85*y)*sheen*fringes+vec3(.28,.24,.33)*sqrt(y)+.22*pow(sheen,vec3(6.));
}
vec3 echo(vec2 p){
 float row=floor(uv.y*(32.+gesture.x*55.));
 float beat=floor(clock*(5.+12.*gesture.y));
 float noise=fract(sin(row+beat*39.)*1397.);
 float jump=(noise-.5)*step(.78-gesture.y*.3,noise)*(.08+.3*strength);
 vec2 d=direction*jump;
 vec2 block=mix(vec2(360.,240.),vec2(64.,48.),strength);
 vec2 k=(floor((p+d)*block)+.5)/block;
 float reflectX=.5-abs(k.x-.5);
 k.x=mix(k.x,reflectX,step(.5,uv.x));
 return vec3(texture(cam,k+.009*direction).r,texture(cam,k).g,texture(cam,k-.009*direction).b)*1.4;
}
