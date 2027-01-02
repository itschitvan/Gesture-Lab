"""Optional Linux headless GLES 3.0 smoke test. Run at the root of Gesture Lab.
Pass a folder as the first argument to capture deterministic shader output.
No webcam or browser access. Uses the actual GLSL strings and a test portrait.
"""
from ctypes import CDLL,c_int,c_uint,c_void_p,c_char_p,c_float,byref,create_string_buffer
from pathlib import Path
import os,re,subprocess,sys,math
os.environ.setdefault('EGL_PLATFORM','surfaceless')
egl=CDLL('libEGL.so.1')
gl=CDLL('libGLESv2.so.2')
ptr=c_void_p
for name in ['eglGetDisplay','eglCreatePbufferSurface','eglCreateContext']:
    getattr(egl,name).restype=ptr
def ints(*v): return (c_int*len(v))(*v)
def floats(*v): return (c_float*len(v))(*v)
display=ptr(egl.eglGetDisplay(0))
assert egl.eglInitialize(display,None,None)
config=ptr()
count=c_int()
assert egl.eglChooseConfig(display,ints(0x3033,1,0x3040,64,0x3024,8,0x3023,8,0x3022,8,0x3038),byref(config),1,byref(count)) and count.value
w,h=768,512
surface=ptr(egl.eglCreatePbufferSurface(display,config,ints(0x3057,w,0x3056,h,0x3038)))
context=ptr(egl.eglCreateContext(display,config,None,ints(0x3098,3,0x3038)))
assert egl.eglMakeCurrent(display,surface,surface,context)
gl.glGetString.restype=c_char_p
print('Renderer',gl.glGetString(0x1f01),flush=True)
root=Path('apps/prism')
code=(root/'render.ts').read_text()
program=gl.glCreateProgram()
for key,kind in [('vert',0x8B31),('frag',0x8B30)]:
    src=re.search(r'const '+key+r'\s*=\s*`(.*?)`',code,re.S)[1]
    src=src.replace('${effects}',(root/'effects.glsl').read_text())
    shader=gl.glCreateShader(kind)
    gl.glShaderSource(shader,1,byref(c_char_p(src.encode())),None)
    gl.glCompileShader(shader)
    ok=c_int()
    gl.glGetShaderiv(shader,0x8B81,byref(ok))
    if not ok.value:
        log=create_string_buffer(5000)
        gl.glGetShaderInfoLog(shader,5000,None,log)
        raise ValueError(log.value)
    gl.glAttachShader(program,shader)
gl.glLinkProgram(program)
gl.glGetProgramiv(program,0x8B82,byref(ok))
assert ok.value
gl.glUseProgram(program)
gl.glViewport(0,0,w,h)
def loc(name): return gl.glGetUniformLocation(program,name.encode())
def scalar(name,v):gl.glUniform1f(loc(name),c_float(v))
def pair(name,x,y):gl.glUniform2f(loc(name),c_float(x),c_float(y))
def flag(name,v):gl.glUniform1i(loc(name),int(v))
texture=c_uint()
gl.glGenTextures(1,byref(texture))
gl.glBindTexture(3553,texture)
for k in [10241,10240]:gl.glTexParameteri(3553,k,9729)
for k in [10242,10243]:gl.glTexParameteri(3553,k,33071)
sample=subprocess.check_output(['ffmpeg','-loglevel','error','-i',str(root/'portrait.webp'),'-vf','scale=768:768','-f','rawvideo','-pix_fmt','rgba','-'])
gl.glTexImage2D(3553,0,6408,768,768,0,6408,5121,c_char_p(sample))
buf=c_uint()
gl.glGenBuffers(1,byref(buf))
gl.glBindBuffer(34962,buf)
gl.glEnableVertexAttribArray(0)
gl.glVertexAttribPointer(0,4,5126,0,16,None)
pair('scale',1.32,.88)
pair('center',.55,.5)
scalar('opacity',1)
scalar('stretch',0)
out=create_string_buffer(w*h*4)
def render(effect=None,t=0):
    a=[.25+.07*math.sin(t),.66+.13*math.cos(t),0,1]
    b=[.17+.08*math.sin(2*t),.32+.14*math.sin(t),0,0]
    c=[.80+.045*math.sin(t),.22-.08*math.cos(t),1,0]
    d=[.85+.03*math.sin(t),.65+.17*math.sin(t),1,1]
    data=[0,0,0,0,2,0,0,0,0,2,0,0]+a+b+c+a+c+d
    gl.glBufferData(34962,4*len(data),floats(*data),35048)
    flag('grid',0)
    flag('baseLayer',1)
    gl.glDrawArrays(4,0,3)
    if effect is not None:
        flag('baseLayer',0)
        flag('light',0)
        angle=.32*math.sin(t)
        pair('direction',math.cos(angle),math.sin(angle))
        scalar('strength',.75+.21*math.sin(t))
        scalar('angle',angle)
        gl.glUniform3fv(loc('weights'),1,floats(*effect[:3]))
        gl.glUniform3fv(loc('extra'),1,floats(*(effect[3:] or [0,0,0])))
        scalar('clock',t)
        flag('grid',1)
        gl.glUniform2fv(loc('corners[0]'),4,floats(*(a[:2]+b[:2]+c[:2]+d[:2])))
        gl.glDisableVertexAttribArray(0)
        gl.glDrawArrays(4,0,16*16*6)
        gl.glEnableVertexAttribArray(0)
    gl.glReadPixels(0,0,w,h,6408,5121,out)
    assert gl.glGetError()==0
    return out.raw
base=render()
frames=[]
for i in range(6):
    frame=render([int(i==j) for j in range(6)])
    assert frame not in frames
    frames.append(frame)
    changed=0
    for y in range(h):
        for x in range(w):
            p=4*(x+(h-1-y)*w)
            if frame[p:p+3]==base[p:p+3]:continue
            changed+=1
            X,Y=(x+.5)/w,(y+.5)/h
            for (j,k),(l,m) in zip([(.25,.79),(.17,.32),(.80,.14),(.85,.65)],[(.17,.32),(.80,.14),(.85,.65),(.25,.79)]):
                assert (l-j)*(Y-k)-(m-k)*(X-j)>-.00002
    assert changed>w*h*.20
    print(['Chroma','Contour','Thermal','Liquid','Foil','Echo'][i],changed,'changed pixels, zero outside',flush=True)
if len(sys.argv)>1:
    path=Path(sys.argv[1])
    path.mkdir(parents=True,exist_ok=True)
    for name,frame in zip(['chroma','contour','thermal'],frames):
        subprocess.run(['ffmpeg','-loglevel','error','-y','-s','768x512','-f','rawvideo','-pix_fmt','rgba','-i','-','-vf','vflip','-frames:v','1',str(path/(name+'.png'))],input=frame,check=True)
    proc=subprocess.Popen(['ffmpeg','-y','-loglevel','error','-s','768x512','-f','rawvideo','-pix_fmt','rgba','-r','24','-i','-','-vf','vflip','-c:v','libx264','-crf','17','-pix_fmt','yuv420p','-movflags','+faststart',str(path/'PRISM.mp4')],stdin=subprocess.PIPE)
    for i in range(216):
        t=i/216*math.pi*2
        mix=max(0,(i%72-60)/12)
        weights=[0.,0.,0.]
        weights[i//72]=1-mix
        weights[(i//72+1)%3]=mix
        proc.stdin.write(render(weights,t))
    proc.stdin.close()
    assert proc.wait()==0
