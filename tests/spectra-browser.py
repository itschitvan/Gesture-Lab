"""Test the built scanner with an unannotated webcam fixture. See volume/README.md."""
import hashlib
import io
import os
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import numpy as np
from PIL import Image
from playwright.sync_api import sync_playwright

base = "/v2/spectra/"
dist = Path(os.getenv("DIST", "dist")).resolve()
output = Path(os.getenv("OUT", "/tmp/spectra-regression"))
output.mkdir(parents=True, exist_ok=True)
camera = Path(os.getenv("CAMERA", "cam.y4m")).resolve()
flags = [
    "--enable-unsafe-swiftshader", "--use-gl=angle", "--use-angle=swiftshader",
    "--ignore-gpu-blocklist", "--disable-dev-shm-usage",
    "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream",
    "--use-file-for-fake-video-capture=" + str(camera),
]


class Assets(SimpleHTTPRequestHandler):
    def do_GET(self):
        if not self.path.startswith(base):
            self.send_error(404)
            return
        self.path = "/" + self.path[len(base):]
        try:
            super().do_GET()
        except (BrokenPipeError, ConnectionResetError):
            # A failed worker cancels the other worker's pending downloads.
            pass

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=dist, **kwargs)

    def log_message(self, *args):
        pass


server = ThreadingHTTPServer(("127.0.0.1", 0), Assets)
threading.Thread(target=server.serve_forever, daemon=True).start()
url = f"http://127.0.0.1:{server.server_port}{base}spectra/"
# Observe messages without supplying, modifying or replaying detector results.
observer = """
window.pairs=[];
const pending=new Map();
window.Worker=class extends Worker {
  constructor(...args) {
    super(...args);
    this.addEventListener('message',({data:d})=>{
      if (!d.t) return;
      if (!pending.has(d.t)) {pending.set(d.t,d); return;}
      const q={...pending.get(d.t),...d};
      pending.delete(d.t);
      pairs.push({t:d.t,ms:performance.now()-d.t,face:q.face?.length||0,
                  hands:q.hands.length,jaw:q.jaw});
      window.lastPair=q;
    });
  }
};
"""


def click(page, name):
    page.evaluate("name=>document.getElementById(name).click()", name)


def wait(page, n):
    for _ in range(1100):
        if page.evaluate("pairs.length") >= n:
            return
        message = page.inner_text("#error")
        assert not message, message
        page.wait_for_timeout(100)
    raise TimeoutError(page.inner_text("body"))


def drag(page, x, y, x2, y2):
    page.mouse.move(x, y)
    page.mouse.down()
    page.mouse.move(x2, y2, steps=2)
    page.mouse.up()


def shot(page, name):
    raw = page.screenshot(path=output / (name + ".png"), scale="css")
    return np.asarray(Image.open(io.BytesIO(raw))).astype(int)


def compare(page, name):
    on = shot(page, name)
    click(page, "overlay")
    off = shot(page, name + "-off")
    click(page, "overlay")
    rects = page.eval_on_selector_all(
        "#frames .frame",
        "a=>a.map(r=>[r.offsetLeft,r.offsetTop,r.offsetWidth,r.offsetHeight])",
    )
    delta = np.max(np.abs(on - off), axis=2)
    inside = np.zeros_like(delta, dtype=bool)
    counts = []
    for x, y, w, h in rects:
        inside[y:y+h, x:x+w] = True
        # Exclude the frame itself, with the same controls on both shots.
        cut = delta[y+4:y+h-4, x+4:x+w-4]
        counts.append(int((cut > 15).sum()))
    outside = int((delta[~inside] > 4).sum())
    print(name, rects, counts, "outside", outside)
    assert outside == 0, name
    return counts


def regression(browser):
    page = browser.new_page(viewport={"width": 960, "height": 540},
                            device_scale_factor=float(os.getenv("DPR", "1")))
    page.set_default_timeout(100000)
    requests = []
    page.on("response", lambda response: requests.append(response))
    page.add_init_script(observer)
    page.goto(url + os.getenv("ENTRY", ""))
    page.click("#start")
    wait(page, 7)
    assert page.locator(".live #feed:visible").count() == 1
    click(page, "pause")
    page.keyboard.press("h")
    print("detectors", page.evaluate("pairs.slice(0,8)"))
    assert page.locator("#frames .frame").count() == 0
    assert page.evaluate("pairs.some(p=>p.face===478 && p.hands===2)")
    # Nine visible fingertip centers marked manually on this test photograph.
    # The upper thumb is hidden. Compare against full-frame measurements only.
    tips = page.evaluate("""()=>lastPair.hands.map(h=>[4,8,12,16,20].map(i=>
          [(1-h[i].x)*960,h[i].y*540])).sort((a,b)=>a[1][1]-b[1][1])""")
    observed = np.asarray(tips[0][1:] + tips[1])
    labels = np.array([[399,226],[396,209],[408,197],[422,186],
                       [606,423],[636,419],[655,398],[649,378],[630,354]])
    errors = np.linalg.norm(observed-labels, axis=1)
    print("Rough fingertip distance in px, median/max", np.median(errors), max(errors))
    assert np.median(errors) < 10 and max(errors) < 24
    shot(page, "startup")
    drag(page, 235, 65, 755, 470)
    compare(page, "full")
    page.keyboard.press("d")
    page.wait_for_timeout(1200)
    print(page.inner_text("output"))
    shot(page, "debug")
    page.keyboard.press("d")
    page.keyboard.press("c")
    drag(page, 425, 256, 542, 342)
    face = compare(page, "face")
    page.keyboard.press("c")
    drag(page, 369, 162, 512, 253)
    drag(page, 507, 337, 693, 443)
    hands = compare(page, "hands")
    page.keyboard.press("c")
    for y in (191, 261, 361):
        drag(page, 327, y, 713, y+29)
    strips = compare(page, "strips")
    page.keyboard.press("c")
    drag(page, 45, 72, 198, 322)
    assert compare(page, "background") == [0]
    page.keyboard.press("c")
    for y in (191, 261, 361):
        drag(page, 327, y, 713, y+29)
    page.set_viewport_size({"width": 880, "height": 670})
    page.wait_for_timeout(300)
    resized = compare(page, "resize")
    page.keyboard.press("r")
    print("reset", page.locator("#frames .frame").count())
    found = set()
    for response in requests:
        if not response.url.startswith("http"):
            continue
        assert response.ok, response.url
        part = response.url.split(base)[1]
        for asset in ("skull-", ".wasm", "vision.worker-", "vision_wasm_module_internal-",
                      "face.task", "hand.task", "main-"):
            if asset in part and part not in found:
                digest = hashlib.sha256(response.body()).digest()
                assert digest == hashlib.sha256((dist / part).read_bytes()).digest()
                found.add(part)
    print("verified", sorted(found))
    assert not any("?classic" in r.url for r in requests)
    assert all(any(token in part for part in found)
               for token in ("skull-", ".wasm", "vision.worker-", "face.task", "hand.task",
                             "main-", "vision_wasm_module_internal-", ".css"))
    assert page.locator("#frames .frame").count() == 0
    assert len(face) == 1 and face[0] > 1000
    assert len(hands) == 2 and min(hands) > 500
    assert len(strips) == len(resized) == 3 and min(strips+resized) > 100
    click(page, "exit")
    assert page.evaluate("document.querySelector('video').srcObject===null")
    page.close()


def failures(browser):
    no_gl = """
      const original=HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext=function(type,...args) {
        return type==='webgl2'?null:original.call(this,type,...args);
      };
    """
    bad_shader = """
      const original=WebGL2RenderingContext.prototype.shaderSource;
      WebGL2RenderingContext.prototype.shaderSource=function(shader,text) {
        original.call(this,shader,text.includes('regionCount')?'invalid shader':text);
      };
    """
    for name, route, init, expect in [
        ("mesh", "**/skull-*.glb", None, "GLB"),
        ("webgl", None, no_gl, "WebGL"),
        ("shader", None, bad_shader, "shader"),
        ("worker", "**/vision.worker-*.js", None, "tracker"),
        ("face", "**/models/face.task", None, "face tracker"),
        ("hand", "**/models/hand.task", None, "hand tracker"),
        ("wasm", "**/*.wasm", None, "WASM"),
        ("lost", None, None, "WebGL was lost"),
    ]:
        page = browser.new_page(viewport={"width": 720, "height": 406})
        page.set_default_timeout(100000)
        if init:
            page.add_init_script(init)
        if route:
            page.route(route, lambda request: request.abort())
        page.goto(url)
        if name in ("worker", "face", "hand", "wasm", "lost"):
            page.click("#start")
        if name == "lost":
            page.wait_for_selector("#feed:visible")
            page.evaluate("""()=>document.getElementById('skeleton')
                .getContext('webgl2').getExtension('WEBGL_lose_context').loseContext()""")
        page.wait_for_selector("#error:not(:empty)")
        msg = page.inner_text("#error")
        print(name, msg)
        assert expect in msg
        assert page.locator("#frames .frame").count() == 0
        assert page.evaluate("document.querySelector('video').srcObject===null")
        page.close()


if __name__ == "__main__":
    if not camera.is_file() or not (dist / "spectra/index.html").is_file():
        raise SystemExit("Build with LAB_BASE=/v2/spectra/ and provide CAMERA as in the SPECTRA README.")
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM"), args=flags)
        regression(browser)
        if os.getenv("FAULTS") == "1":
            failures(browser)
        browser.close()
