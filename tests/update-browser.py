"""Test ordinary release activation and the next-version update button in Chromium."""
import json
import os
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from shutil import copytree, copy2
import sys
from tempfile import TemporaryDirectory
from threading import Thread
from playwright.sync_api import sync_playwright, expect

root=Path(__file__).resolve().parents[1]
previous=Path(sys.argv[1]).resolve()
preset={"id":"existing","source":"user","badge":"MIT PRESET","name":"Eksisterende preset",
        "settings":{"shutter":"1/250","iso":"Auto"},"tags":["child","indoor"],
        "baseProfileId":"children-playing-indoor"}


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self,*args):
        pass

    def end_headers(self):
        # Mirrors the long cache header observed on Simply static assets.
        if not self.path.endswith("/") and "." in self.path.split("?")[0]:
            self.send_header("Cache-Control","max-age=31536000")
        super().end_headers()


def copy_app(source,target):
    for dirname in ("src","public"):
        copytree(source/dirname,target/dirname,dirs_exist_ok=True)
    worker=target/"service-worker.js"
    # Python's static server truncates Last-Modified to whole seconds. Give the
    # two simulated deploys distinct validators even if both finish in one second.
    stamp=worker.stat().st_mtime+2 if worker.exists() else 1600000000
    for name in ("index.html","service-worker.js"):
        copy2(source/name,target/name)
    os.utime(worker,(stamp,stamp))


def wait_update(page,scope,condition,timeout_ms=16000):
    page.evaluate("""async ([scope,condition,wait]) => {
      const deadline=Date.now()+wait;
      while (Date.now()<deadline) {
        const reg=await navigator.serviceWorker.getRegistration(scope);
        const keys=await caches.keys();
        if(condition==="waiting" && reg?.waiting) return;
        if(condition==="stable" && reg?.active?.state==="activated" && !reg.waiting &&
            keys.some(k=>k.includes("v0.34.1-1"))) return;
        await new Promise(r=>setTimeout(r,80));
      }
      throw Error(condition+" unavailable");
    }""",[scope,condition,timeout_ms])


with TemporaryDirectory() as temp, sync_playwright() as pw:
    app=Path(temp)/"fotohjaelper"
    app.mkdir()
    copy_app(previous,app)
    server=ThreadingHTTPServer(("127.0.0.1",0),partial(QuietHandler,directory=temp))
    Thread(target=server.serve_forever,daemon=True).start()
    origin=f"http://127.0.0.1:{server.server_port}"
    url=origin+"/fotohjaelper/"
    browser=pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
    context=browser.new_context(viewport={"width":390,"height":844},is_mobile=True,has_touch=True)
    page=context.new_page()
    page.goto(url)
    page.locator("#search-input").wait_for()
    page.wait_for_function("navigator.serviceWorker.controller?.state==='activated'")
    previous_keys=page.evaluate("caches.keys()")
    assert any("v0.34.0" in key for key in previous_keys),previous_keys
    page.evaluate("""async value=>{
      localStorage.setItem("photoAssistant.presets",JSON.stringify([value]));
      await caches.open("unrelated-cache");
    }""",preset)
    copy_app(root,app)
    page.reload()
    page.evaluate("navigator.serviceWorker.ready.then(reg=>reg.update()).then(()=>true)")
    wait_update(page,url,"waiting")
    page.close()
    page=context.new_page()
    page.goto(origin+"/")
    wait_update(page,url,"stable")
    page.goto(url)
    page.wait_for_function("navigator.serviceWorker.controller?.state==='activated'")
    assert page.evaluate("JSON.parse(localStorage.getItem('photoAssistant.presets'))")==[preset]
    keys=page.evaluate("caches.keys()")
    assert "unrelated-cache" in keys and not set(previous_keys)&set(keys),keys
    page.locator("[data-add-tags=child]").click()
    page.locator("[data-add-tags=indoor]").click()
    page.locator("#search-input").press_sequentially("inden")
    print("0.34.0 → 0.34.1 · almindelig genåbning, andet cachelager og preset bevaret",flush=True)

    sw=app/"service-worker.js"
    original=sw.read_text()
    stamp=sw.stat().st_mtime+2
    sw.write_text(original.replace("v0.34.1-1","v0.34.1-2-qa"))
    os.utime(sw,(stamp,stamp))
    # Simulates the next available build; no change of app source and no real deploy.
    page.evaluate("navigator.serviceWorker.getRegistration().then(r=>r.update()).then(()=>true)")
    expect(page.locator("[data-update-app]")).to_be_visible(timeout=12000)
    with page.expect_navigation(wait_until="domcontentloaded"):
        page.locator("[data-update-app]").click()
    expect(page.locator("[data-remove-tag=child]")).to_be_visible()
    expect(page.locator("[data-remove-tag=indoor]")).to_be_visible()
    expect(page.locator("#search-input")).to_have_value("inden")
    assert page.evaluate("JSON.parse(localStorage.getItem('photoAssistant.presets'))")==[preset]
    assert any(k.endswith("v0.34.1-2-qa") for k in page.evaluate("caches.keys()"))
    context.set_offline(True)
    page.goto(url)
    page.locator("[data-view=presets]").click()
    expect(page.get_by_text("Eksisterende preset",exact=True)).to_be_visible()
    assert page.locator("[data-starter]").count()==106
    print("Opdatér-knap · simulering af næste cacheversion, søgning og preset bevaret, offline virker",flush=True)
    context.close()
    browser.close()
    server.shutdown()
