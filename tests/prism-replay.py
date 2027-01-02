"""Run offline CV on a private mirrored recording. Start npm run dev first.
Usage: python tests/prism-replay.py mirrored-recording.mp4
Needs FFmpeg, Python Playwright and Chromium. JPEGs are temporary.
"""
import argparse
import base64
import collections
import os
from pathlib import Path
import statistics
import subprocess
import tempfile

from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("video", type=Path)
parser.add_argument("--clean", nargs=2, action="append", type=int, default=[],
                    help="Expect no lens in a zero-based [start, end) frame range.")
parser.add_argument("--active", nargs=2, action="append", type=int, default=[],
                    help="Require fresh paired anchors throughout [start, end).")
options = parser.parse_args()
video = options.video.resolve(strict=True)
states = []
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
      const {LiveLens}=await import('/prism/tracking.ts');
      const hands=new LiveLens();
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
          return {ms,state:sample.state,distances,visible:!!sample.quad};
        }finally {image.close()}
      };
    }""")
    for index, frame in enumerate(sorted(Path(folder).glob("*.jpg"))):
        data = base64.b64encode(frame.read_bytes()).decode("ascii")
        result = page.evaluate("args=>processSample(args)", [data, index])
        stats[result["state"]] += 1
        states.append((result["state"], result["visible"]))
        times.append(result["ms"])
        distances.extend(result["distances"])
    page.evaluate("controller.abort()")
    browser.close()

print("30 Hz source frames", len(times), dict(stats))
print("Median inference, ms", round(statistics.median(times), 2))
for expected, intervals in [("clean", options.clean), ("active", options.active)]:
    for start, end in intervals:
        if not 0 <= start < end <= len(states):
            raise SystemExit(f"Invalid frame range {start} to {end}")
        matched = sum(state == "paired" if expected == "active" else not visible
                      for state, visible in states[start:end])
        print(expected, start, end, matched, "/", end-start)
        if matched != end-start:
            raise SystemExit("Unexpected lens state")
if distances:
    print("p95 raw landmark to anchor, px", round(sorted(distances)[int(.95*(len(distances)-1))], 2))
    print("Median raw landmark to anchor, px", round(statistics.median(distances), 2))
elif not options.clean:
    raise SystemExit("No paired detections")
