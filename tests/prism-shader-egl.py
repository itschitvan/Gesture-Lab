import os,ctypes as C, numpy as np
from pathlib import Path
os.environ['EGL_PLATFORM']='surfaceless'
E=C.CDLL('libEGL.so.1');G=C.CDLL('libGLESv2.so.2')
I=C.c_int;U=C.c_uint;P=C.c_void_p;F=C.c_float;S=C.c_char_p
def bind(lib,name,restype,*args):
    f=getattr(lib,name);f.restype=restype;f.argtypes=args;return f
def egl(name,ret,*args):return bind(E,name,ret,*args)
def gl(name,ret,*args):return bind(G,name,ret,*args)
get=egl('eglGetDisplay',P,P);d=get(None)
major=I();minor=I();assert egl('eglInitialize',U,P,P,P)(d,C.byref(major),C.byref(minor))
assert egl('eglBindAPI',U,U)(0x30A0)
config=P();n=I()
a=(I*13)(0x3033,1,0x3040,0x40,0x3024,8,0x3023,8,0x3022,8,0x3021,8,0x3038)
assert egl('eglChooseConfig',U,P,P,P,I,P)(d,a,C.byref(config),1,C.byref(n)) and n.value
w=h=128;pa=(I*5)(0x3057,w,0x3056,h,0x3038)
surf=egl('eglCreatePbufferSurface',P,P,P,P)(d,config,pa);assert surf
ca=(I*3)(0x3098,3,0x3038);ct=egl('eglCreateContext',P,P,P,P,P)(d,config,None,ca);assert ct
assert egl('eglMakeCurrent',U,P,P,P,P)(d,surf,surf,ct)
print('OpenGL:',gl('glGetString',S,U)(0x1F02))
def shader(typ,src):
    s=gl('glCreateShader',U,U)(typ);p=S(src.encode());gl('glShaderSource',None,U,I,P,P)(s,1,C.byref(p),None);gl('glCompileShader',None,U)(s)
    ok=I();gl('glGetShaderiv',None,U,U,P)(s,0x8B81,C.byref(ok))
    if not ok.value:
        buf=C.create_string_buffer(4096);gl('glGetShaderInfoLog',None,U,I,P,P)(s,4096,None,buf);raise RuntimeError(buf.value)
    return s
vertex='#version 300 es\nprecision highp float; const vec2 P[3]=vec2[](vec2(-1.,-1.),vec2(3.,-1.),vec2(-1.,3.)); out vec2 v_uv; void main(){vec2 p=P[gl_VertexID];gl_Position=vec4(p,0.,1.);v_uv=vec2((p.x+1.)*.5,(1.-p.y)*.5);}'
fs=(Path(__file__).resolve().parents[1] / 'apps/prism/lens.frag').read_text()
pr=gl('glCreateProgram',U)()
for st,src in [(0x8B31,vertex),(0x8B30,fs)]:gl('glAttachShader',None,U,U)(pr,shader(st,src))
gl('glLinkProgram',None,U)(pr);ok=I();gl('glGetProgramiv',None,U,U,P)(pr,0x8B82,C.byref(ok));assert ok.value
gl('glUseProgram',None,U)(pr)
vao=U();gl('glGenVertexArrays',None,I,P)(1,C.byref(vao));gl('glBindVertexArray',None,U)(vao)
tex=U();gl('glGenTextures',None,I,P)(1,C.byref(tex));gl('glBindTexture',None,U,U)(0x0DE1,tex)
for k,v in [(0x2801,0x2600),(0x2800,0x2600),(0x2802,0x812F),(0x2803,0x812F)]:gl('glTexParameteri',None,U,U,I)(0x0DE1,k,v)
y,x=np.indices((h,w));rgb=np.stack([x*2,y*2,(x^y)*2,np.full((h,w),255)],axis=2).astype(np.uint8)
gl('glTexImage2D',None,U,I,I,I,I,I,U,U,P)(0x0DE1,0,0x1908,w,h,0,0x1908,0x1401,rgb.ctypes.data)
loc=lambda name:gl('glGetUniformLocation',I,U,S)(pr,name.encode())
u1=lambda name,v:gl('glUniform1i',None,I,I)(loc(name),v)
uf=lambda name,v:gl('glUniform1f',None,I,F)(loc(name),v)
u2=lambda name,a,b:gl('glUniform2f',None,I,F,F)(loc(name),a,b)
quad=(F*8)(.25,.25,.75,.25,.75,.75,.25,.75)
gl('glUniform2fv',None,I,I,P)(loc('u_quad[0]'),4,quad);u2('u_source',w,h);u2('u_view',w,h);u1('u_mirror',0);u1('u_image',0);uf('u_strength',.85);uf('u_clock',1)
gl('glViewport',None,I,I,I,I)(0,0,w,h)
def render(enabled,preset):
    u1('u_enabled',enabled);u1('u_preset',preset);gl('glDrawArrays',None,U,I,I)(4,0,3)
    out=np.zeros((h,w,4),dtype=np.uint8);gl('glReadPixels',None,I,I,I,I,U,U,P)(0,0,w,h,0x1908,0x1401,out.ctypes.data);return out
base=render(0,0);mask=(x>=32)&(x<96)&(y>=32)&(y<96)
for i in range(3):
    arr=render(1,i);changed=np.any(arr!=base,axis=2);outside=int((changed&~mask).sum());inside=int((changed&mask).sum())
    print(i,'changed inside:',inside,'outside:',outside)
    assert outside==0 and inside>100
print('PASS: actual GLSL ES 3.0 compiled and rendered; all 3 effects preserved every outside pixel')
