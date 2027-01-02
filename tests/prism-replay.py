"""Run offline CV on a private mirrored recording. Start npm run dev first.
Usage: python tests/prism-replay.py mirrored-recording.mp4
Needs FFmpeg, Python Playwright and Chromium. JPEGs are temporary.
"""
import base64
import collections
import os
from pathlib import Path
import statistics
import subprocess
import sys
import tempfile

from playwright.sync_api import sync_playwright

video = Path(sys.argv[1]).resolve(strict=True)
stats = collections.Counter()
times = []
distances = []
args = ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"] if os.environ.get("PRISM_SOFTWARE") else []
with tempfile.TemporaryDirectory() as folder, sync_playwright() as pw:
    # Undo the existing mirror before projecting once into display space.
    subprocess.run([
        "ffmpeg", "-v", "error", "-i", str(video), "-an", "-vf",
        "fps=30,scale=960:-2,hflip", "-q:v", "2", str(Path(folder) / "%06d.jpg")
    ], check=True)
    browser = pw.chromium.launch(executable_path=os.environ.get("CHROMIUM"), args=args)
    page = browser.new_page()
    # Avoid starting the portrait renderer alongside the detector benchmark.
    page.goto(os.environ.get("PRISM_DEV", "http://localhost:5173") + "/prism/mark.svg")
    page.evaluate("""async () => {
      const {engine}=await import('/prism/engine.ts');
      const {Hands}=await import('/prism/tracking.ts');
      const hands=new Hands();
      window.controller=new AbortController();
      const runner=await engine(controller.signal);
      if(runner.backend!=="Worker") throw Error("Worker unavailable");
      window.processSample=async ([base64,index])=>{
        const bytes=Uint8Array.from(atob(base64),x=>x.charCodeAt(0));
        const input=await createImageBitmap(new Blob([bytes],{type:'image/jpeg'}));
        const time=index*1000/30;
        const {image,detections,ms}=await runner.detect(input,time);
        try {
          const {width,height}=image;
          hands.feed(detections,time,width/height);
          const sample=hands.frame(time,image,image);
          const distances=[];
          if(sample.state==="paired"){
            for(const [i,k,j] of [[0,0,4],[1,0,8],[2,1,8],[3,1,4]]){
              const p=sample.map(sample.live[k].points[j]),q=sample.quad[i];
              distances.push(Math.hypot((p.x-q.x)*width,(p.y-q.y)*height));
            }
          }
          return {ms,state:sample.state,distances};
        }finally {image.close()}
      };
    }""")
    for index, frame in enumerate(sorted(Path(folder).glob("*.jpg"))):
        data = base64.b64encode(frame.read_bytes()).decode("ascii")
        result = page.evaluate("args=>processSample(args)", [data, index])
        stats[result["state"]] += 1
        times.append(result["ms"])
        distances.extend(result["distances"])
    page.evaluate("controller.abort()")
    browser.close()

print("30 Hz source frames", len(times), dict(stats))
print("Median inference, ms", round(statistics.median(times), 2))
if distances:
    print("Median raw landmark to anchor, px", round(statistics.median(distances), 2))
else:
    raise SystemExit("No paired detections")
