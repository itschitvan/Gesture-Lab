"""Browser regression at the Test Studio entry. Supply unmirrored Y4M loops
of open palms and the two-hand frame. This only instruments the browser.
An optional third loop alternates upright palms and framing hands.
Use PRISM_STUDIO for the chooser URL or PRISM_URL for the direct entry.
"""
import os
from pathlib import Path
from statistics import median
import sys
import time
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

entry = os.getenv("PRISM_STUDIO") or os.getenv("PRISM_URL", "http://localhost:4173/v2/prism/prism/")
# Observe production worker replies, texture sources and draw commands.
# Compute cover and mirror independently in CSS coordinates.
probe = """{
  const data=window.probe={uploads:0,pairs:0,meshes:0,armed:0,sequence:[],errors:[],faults:[]};
  const replies=new WeakMap(), watched=new WeakSet(), names=new WeakMap();
  let frame,corners,clock;
  function record(value){
    if(data.sequence.at(-1)!==value)data.sequence.push(value);
  }
  const camera=()=>document.body?.dataset.mode==='camera';
  function watch(proto,key,fn){
    const original=proto[key];
    proto[key]=function(...args){
      const result=original.apply(this,args);
      fn.call(this,args,result);
      return result;
    };
  }
  watch(Worker.prototype,'postMessage',function(){
    if(watched.has(this))return;
    watched.add(this);
    this.addEventListener('message',({data:r})=>{
      if(r.image)replies.set(r.image,r.detections);
    });
  });
  const gl=WebGL2RenderingContext.prototype;
  watch(gl,'getUniformLocation',([_,name],loc)=>{if(loc)names.set(loc,name)});
  for(const method of ['texImage2D','texSubImage2D'])watch(gl,method,function(args){
    if(this.canvas.id!=='art'||!camera())return;
    const image=args.at(-1), hands=replies.get(image);
    if(!hands){data.faults.push('unpaired texture');return}
    // Independent label for these upright clips only. Both middle
    // fingers clearly above their knuckles indicate an open-palm segment.
    const palms=hands.length===2&&hands.every(({points:p})=>p[9].y-p[12].y>.12);
    if(palms)record('open');
    frame={hands,w:image.width,h:image.height,seen:false,palms};
    data.uploads++;if(hands.length===2)data.pairs++;
  });
  watch(gl,'uniform2fv',([loc,list])=>{
    if(names.get(loc)?.startsWith('corners'))corners=Array.from(list);
  });
  watch(gl,'uniform1f',([loc,value])=>{if(names.get(loc)==='clock')clock=value});
  watch(gl,'drawArrays',function([_,first,n]){
    if(this.canvas.id!=='art'||n<=3)return;
    if(document.body.dataset.mode==='home')data.faults.push('preset on home');
    if(!camera())return;
    data.meshes++;
    if(clock!==0)data.faults.push('live clock');
    if(!frame||frame.hands.length!==2){data.faults.push('unexpected mesh');return}
    if(frame.palms)data.faults.push('surface on open palms');
    record('lens');
    if(frame.seen)return;
    frame.seen=true;data.armed++;
    if(n!==1536 || !corners){data.faults.push('expected convex frame');return}
    const {w,h,hands}=frame, scale=Math.max(innerWidth/w,innerHeight/h);
    function errors([a,b]){
      return [[a,4],[a,8],[b,8],[b,4]].map(([hand,j],i)=>{
        const p=hand.points[j];
        return Math.hypot((corners[2*i]-.5)*innerWidth+(p.x-.5)*w*scale,
          (corners[2*i+1]-.5)*innerHeight-(p.y-.5)*h*scale);
      });
    }
    const a=errors(hands), b=errors(hands.slice().reverse());
    data.errors.push(...(Math.max(...a)<Math.max(...b)?a:b));
  });
}"""


def run(pw, clip, positive, cycle=False):
    flags = ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream",
             "--use-file-for-fake-video-capture=" + str(Path(clip).resolve(strict=True))]
    if os.getenv("PRISM_SOFTWARE"):
        flags += ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM"), args=flags)
    page = browser.new_page(viewport={"width": 700, "height": 400})
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.add_init_script(probe)
    page.goto(entry)
    if os.getenv("PRISM_STUDIO"):
        page.click('a[href="/v2/prism/prism/"]')
        assert urlsplit(page.url).path == "/v2/prism/prism/"
    print(page.url, page.get_attribute("script[type=module]", "src"), flush=True)
    page.click("#camera", timeout=60000)

    def wait_for(expression, timeout):
        deadline = time.monotonic() + timeout / 1000
        while time.monotonic() < deadline:
            if page.evaluate(expression):
                return
            page.wait_for_timeout(100)
        raise AssertionError((expression, page.inner_text("#message")))

    try:
        wait_for("probe.pairs>=20", timeout=90000)
        if cycle:
            wait_for("probe.sequence.join(',').includes('open,lens,open,lens')", timeout=60000)
            wait_for("probe.armed>=6", timeout=30000)
        elif positive:
            wait_for("probe.armed>=4", timeout=45000)
            before = page.evaluate("probe.armed")
            page.set_viewport_size({"width": 640, "height": 360})
            wait_for(f"probe.armed>{before}", timeout=30000)
        else:
            assert page.evaluate("""()=>{
              const c=document.querySelector('#overlay');
              return !c.getContext('2d').getImageData(0,0,c.width,c.height).data.some(Boolean);
            }""")
        if not cycle and os.getenv("PRISM_CAPTURE"):
            page.keyboard.press("h")
            page.screenshot(path=str(Path(os.environ["PRISM_CAPTURE"]) / ("frame.png" if positive else "palms.png")))
    finally:
        stats = page.evaluate("probe")
        distances = stats.pop("errors")
        print(stats, "page errors", errors, flush=True)
        if distances:
            print(len(distances), "corners, median/max CSS px", median(distances), max(distances))
        browser.close()
    assert not errors and not stats["faults"]
    if positive:
        assert len(distances) >= 20 and max(distances) < 6
    else:
        assert stats["meshes"] == 0


with sync_playwright() as pw:
    if len(sys.argv) not in (3, 4):
        raise SystemExit("Supply open.y4m gesture.y4m [cycle.y4m]")
    run(pw, sys.argv[1], False)
    run(pw, sys.argv[2], True)
    if len(sys.argv) == 4:
        run(pw, sys.argv[3], True, cycle=True)
