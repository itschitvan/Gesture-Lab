"""Optional Chromium camera and soak test. Start npm run preview first.
Pass an unmirrored two-hand Y4M clip stored outside the repository.
Requires Python Playwright and Chromium with fake video support.
"""
import os
from pathlib import Path
import sys
import time
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright

url = os.environ.get("PRISM_URL", "http://127.0.0.1:4173/Gesture-Lab/prism/")
clip = Path(sys.argv[1]).resolve(strict=True)
seconds = int(os.environ.get("PRISM_SECONDS", "70"))
flags = [
    "--use-fake-device-for-media-stream",
    "--use-fake-ui-for-media-stream",
    "--use-file-for-fake-video-capture=" + str(clip),
    "--enable-precise-memory-info",
]
if os.environ.get("PRISM_SOFTWARE"):
    flags += ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"]

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get("CHROMIUM"), args=flags)
    page = browser.new_page(viewport={"width": 800, "height": 450})
    errors, external = [], []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.context.on("request", lambda req: external.append(req.url) if req.url.startswith("http") and
                    urlsplit(req.url).netloc != urlsplit(url).netloc else None)
    page.add_init_script("""{
        const get=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
        navigator.mediaDevices.getUserMedia=async options=>{
          if(options.audio)throw Error('Unexpected audio request');
          const stream=await get(options);
          window.tracks=stream.getTracks();
          return stream;
        };
    }""")

    def until(expression, timeout=15000):
        end = time.monotonic() + timeout/1000
        while time.monotonic() < end:
            if page.evaluate(expression):
                return
            page.wait_for_timeout(120)
        raise AssertionError((expression, page.inner_text("#message"), page.text_content("#hud"), errors))

    page.goto(url)
    key = page.keyboard.press
    page.click("#demo")
    for i in range(1, 7):
        key(str(i))
        assert page.get_attribute(f'[data-fx="{i-1}"]', "aria-pressed") == "true"
        page.wait_for_timeout(300)
        assert page.evaluate("document.querySelector('#art').getContext('webgl2').getError()") == 0
    key("m")
    key("f")
    until("!!document.fullscreenElement")
    key("f")
    until("!document.fullscreenElement")
    page.set_viewport_size({"width": 360, "height": 740})
    page.click("#more")
    page.click('[data-fx="4"]')
    page.click("#settings")
    page.click("#tips")
    assert page.get_attribute("#tips", "aria-pressed") == "false"
    key("Escape")
    key("r")
    key("Escape")
    page.set_viewport_size({"width": 640, "height": 360})
    page.click("#camera")
    key("d")
    until("document.querySelector('#hud').textContent.includes('paired')", timeout=60000)
    assert "Worker" in page.inner_text("#hud")
    print("Worker and paired landmarks confirmed")
    key("Space")
    until("document.querySelector('#hud').textContent.includes('Frozen')")
    key("h")
    for selector in ["#overlay", "#hud", "#message", "footer"]:
        assert not page.is_visible(selector)
    with page.expect_download() as download:
        key("p")
    assert Path(download.value.path()).read_bytes().startswith(b"\x89PNG\r\n\x1a\n")
    key("h")
    key("Space")
    key("s")
    page.set_viewport_size({"width": 720, "height": 400})
    start = time.monotonic()
    samples = []
    while time.monotonic() - start < seconds:
        key(str(len(samples) % 6 + 1))
        page.wait_for_timeout(3000)
        assert page.get_attribute("body", "data-mode") == "camera"
        assert page.evaluate("document.querySelector('#art').getContext('webgl2').getError()") == 0
        heap = page.evaluate("performance.memory.usedJSHeapSize")
        sample = page.inner_text("#hud").splitlines()[:4]
        samples.append(sample)
        print(round(time.monotonic()-start, 1), heap, *sample, flush=True)
    key("Escape")
    until("window.tracks.every(t => t.readyState==='ended')")
    page.click("#camera")
    until("window.tracks.some(t => t.readyState==='live')")
    key("Escape")
    until("window.tracks.every(t => t.readyState==='ended')")
    assert not errors, errors
    assert not external, external
    print("PASS", len(samples), "samples, no external requests or uncaught page errors")
    browser.close()
