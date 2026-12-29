"""Run with python3 tests/browser.py [path-to-previous-release] in an isolated Chromium context.
Requires playwright and Pillow. Use CHROMIUM_PATH for a non-default test binary.
"""
import io
import json
import os
import shutil
import struct
import sys
import tempfile
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from PIL import Image
from PIL.TiffImagePlugin import IFDRational
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
assets = ["index.html", "service-worker.js", "public", "src"]
errors = []


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, fmt, *args):
        pass


def copy(source, dest):
    for path in assets:
        if (source/path).is_dir():
            shutil.copytree(source/path, dest/path, dirs_exist_ok=True)
        else:
            shutil.copy2(source/path, dest/path)


def browser_page(browser, width):
    context = browser.new_context(viewport={"width": width, "height": 844},
                                  has_touch=width < 700, is_mobile=width < 700)
    page = context.new_page()
    page.set_default_timeout(6000)
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("request", lambda r: errors.append(r.url) if not r.url.startswith("http://127.0.0.1:") else None)
    return context, page


def expect_page(p, url):
    p.goto(url)
    p.wait_for_selector("#search-input")
    p.wait_for_function("navigator.serviceWorker.controller !== null")
    assert p.evaluate("navigator.serviceWorker.ready.then(r=>r.active.state)") == "activated"


def fits(p):
    assert p.evaluate("document.documentElement.scrollWidth <= innerWidth && innerWidth <= screen.width")
    outside = p.locator("body button, h2, h3, input, select").evaluate_all(
        """els=>els.filter(e=>e.offsetWidth && (e.getBoundingClientRect().right>innerWidth+2 ||
        e.getBoundingClientRect().left < -2)).map(e=>e.textContent)""")
    assert not outside, outside


def query(p, q, id):
    if p.locator('[data-action="clear-tags"]').is_visible():
        p.locator('[data-action="clear-tags"]').click()
    field = p.locator("#search-input")
    field.fill(q)
    field.press("Enter")
    actual = p.locator("[data-open-result]").first.get_attribute("data-open-result")
    assert actual == id, (q, actual)
    p.locator("[data-open-result]").first.click()
    fits(p)


def home(p):
    p.locator('[data-view="home"]').click()


def photo():
    exif = Image.Exif()
    exif[271] = "Canon"
    exif[272] = "Canon EOS 80D"
    exif[33434] = IFDRational(1,250)
    exif[33437] = IFDRational(18,10)
    exif[34855] = 3200
    exif[37386] = 24
    exif[42036] = "<b>Ingen HTML</b>"
    buf = io.BytesIO()
    Image.new("RGB", (4,4)).save(buf, "JPEG", exif=exif)
    return buf.getvalue()


def cr2():
    # Synthetic CR2 header, little-endian TIFF and nested EXIF IFD. No image pixels.
    header = b"II*\x00"+struct.pack("<I",16)+b"CR\x02\x00\x00\x00\x00\x00"
    def ifd(tag,kind,val):
        return struct.pack("<HHHIII",1,tag,kind,1,val,0)
    return header + ifd(0x8769,4,34) + ifd(0x8827,3,1600)


def test_current(browser, width, url):
    c,p = browser_page(browser,width)
    expect_page(p,url)
    fits(p)
    p.locator('[data-theme-choice="light"]').click()
    p.locator('[data-add-tags="christmas"]').click()
    assert p.locator("[data-open-result]").first.get_attribute("data-open-result")=="family-table"
    p.locator('[data-add-tags="child"]').click()
    p.locator('[data-add-tags="playing"]').click()
    assert p.locator("[data-open-result]").first.get_attribute("data-open-result")=="children-playing-indoor"
    p.locator("[data-action=clear-tags]").click()
    field=p.locator("#search-input")
    field.press_sequentially("Juleaften børn leger uden blitz")
    assert field.input_value()=="Juleaften børn leger uden blitz"
    field.press("Enter")
    assert p.locator("[data-remove-tag=no-flash]").count()==1
    assert not p.locator("[data-remove-tag=flash]").count()
    p.locator(".next-step").first.click()
    assert "Q →" in p.locator("#problem-output").inner_text()
    for symptom in ["noise","blurry","wrong-colors","missed-focus","too-bright","flicker"]:
        p.locator("[data-problem="+symptom+"]").click()
        assert p.locator("#problem-output li").count() >= 2
        fits(p)
    p.once("dialog",lambda d:d.accept("Juleleg <b>mit</b>"))
    p.locator("[data-save-official]").click()
    assert "Juleleg <b>mit</b>" in p.locator("#content").inner_text()
    assert not p.locator("#content b").count()
    p.reload()
    p.locator("[data-view=presets]").click()
    assert "Juleleg" in p.locator("#content").inner_text()
    p.once("dialog",lambda d:d.accept("Vores juleaften"))
    p.locator("[data-edit-preset]").first.click()
    assert "Vores juleaften" in p.locator("#content").inner_text()
    uploads=[]
    p.on("request",lambda r: uploads.append(r.url) if r.method!="GET" else None)
    choose=p.locator("#exif-file")
    def attach(name,mime,data):
        choose.set_input_files(dict(name=name,mimeType=mime,buffer=data))
    attach("lokal.jpg","image/jpeg",photo())
    p.wait_for_selector("#save-exif-preset")
    data=p.locator("#exif-output").inner_text()
    assert all(v in data for v in ("Canon EOS 80D","3200","1/250","24mm","f/1.8","<b>Ingen HTML</b>")),data
    assert not p.locator("#exif-output b").count()
    p.once("dialog",lambda d:d.accept("Testfoto"))
    p.locator("#save-exif-preset").click()
    assert p.locator(".user-preset").count()==2
    attach("RAW.CR2","image/x-canon-cr2",cr2())
    p.wait_for_selector("#save-exif-preset")
    assert "1600" in p.locator("#exif-output").inner_text()
    attach("truncated.jpg","image/jpeg",b"\xff\xd8\xff\xe1\x00\x50Exif")
    p.get_by_text("Ingen læsbare EXIF-data",exact=False).wait_for()
    attach("other.cr3","application/octet-stream",b"CR3")
    p.get_by_text("Formatet kan ikke læses lokalt").wait_for()
    assert not uploads
    p.once("dialog",lambda d:d.dismiss())
    p.locator("[data-delete-preset]").first.click()
    assert p.locator(".user-preset").count()==2
    p.once("dialog",lambda d:d.accept())
    p.locator("[data-delete-preset]").first.click()
    assert p.locator(".user-preset").count()==1
    home(p)
    query(p,"Juleaften børn løber uden blitz","children-playing-indoor")
    assert "1/500" in p.locator(".large").inner_text()
    home(p)
    query(p,"juleaften med blitz gruppeportræt","portrait-group-indoor-bounce-flash")
    p.locator("[data-problem=too-dark]").click()
    assert "430EX" in p.locator("#problem-output").inner_text()
    home(p)
    query(p,"familie ved bordet juleaften Av","family-table")
    assert "Auto · sigt efter" in p.locator(".large").inner_text()
    p.locator("[data-problem=too-dark]").click()
    assert "baghjul" in p.locator("#problem-output").inner_text()
    p.locator("[data-explain-setting=shutter]").first.click()
    assert "Kameraet vælger" in p.locator(".detail-explanation").inner_text()
    home(p)
    query(p,"Gruppeportræt ved juletræet","portrait-group-indoor")
    assert "1/125" in p.locator(".large").inner_text()
    home(p)
    query(p,"jul børn leger med 18-55","children-playing-indoor")
    assert "18mm" in p.locator(".large").inner_text() and "f/3.5" in p.locator(".large").inner_text()
    p.locator("[data-view=learn]").click()
    p.locator("[data-learn-topic=av]").click()
    p.locator("[data-learn-answer='1']").click()
    assert "fastholder" in p.locator("#learn-feedback").inner_text()
    p.locator("[data-exposure-control=iso]").press("ArrowRight")
    assert "1 stop lysere" in p.locator(".trainer-balance").inner_text()
    fits(p)
    p.locator('[data-theme-choice="red"]').click()
    assert p.locator(".ambient-field").is_hidden()
    home(p)
    p.locator("[data-action=clear-tags]").click()
    field.fill("juleaften børn leger 70-300")
    field.press("Enter")
    p.locator("[data-relax=long-tele]").click()
    assert p.locator("[data-open-result]").first.get_attribute("data-open-result")=="children-playing-indoor"
    cache=p.evaluate("""async()=>{let names=await caches.keys();let c=await caches.open(names.find(n=>n.includes('v0.34.1')));return (await c.keys()).map(k=>k.url)}""")
    assert len(cache)==30 and any(x.split("?")[0].endswith("three.module.min.js") for x in cache), cache
    c.set_offline(True)
    p.goto(url+"?offline=1")
    p.wait_for_selector("#search-input")
    assert p.locator("html").get_attribute("data-theme")=="red"
    p.locator("[data-action=show-equipment]").click()
    p.wait_for_timeout(500)
    assert "DRIVE-knap" in p.locator("#content").inner_text()
    assert p.evaluate("""async()=>typeof (await import('./src/lib/camera3d.js')).initCamera3D==='function'""")
    model="fallback" if p.locator(".camera3d-fallback").count() else "WebGL"
    fits(p)
    for q,id in [("stjernehimmel","stars-wide-field"),("stjernespor nat","star-trails-sequence"),
                 ("nordlys i bevægelse","aurora-fast"),("koncert langt væk","concert-stage-telephoto"),
                 ("fugl flyver langt væk 55-200","bird-in-air-far"),("mad ved vinduet","food-window-close-up"),
                 ("bulb","bulb-night"),("Juleaften børn leger uden blitz","children-playing-indoor")]:
        home(p)
        query(p,q,id)
        if id=="stars-wide-field":
            p.locator("[data-astro-focal]").press("End")
            assert p.locator("[data-cautious]").inner_text()=="4s"
            p.locator("[data-astro-lens]").select_option("canon-ef-s-18-55-is-stm")
            p.locator("[data-astro-focal]").press("End")
            assert p.locator("[data-limit]").inner_text()=="4s"
        if id=="star-trails-sequence":
            assert "28 sek." in p.locator(".exposure-plan").inner_text()
            assert not p.locator("[data-astro-focal]").count()
        if id=="bulb-night":
            assert "Programhjul på B" in p.locator(".dial-guide").inner_text()
    p.locator("[data-view=presets]").click()
    assert "Vores juleaften" in p.locator("#content").inner_text()
    attach("offline.jpg","image/jpeg",photo())
    p.wait_for_selector("#save-exif-preset")
    assert not uploads
    print(width,"OK ·",len(cache),"cache entries · offline + EXIF + presets ·",model,flush=True)
    c.close()


def migrate(browser, folder, base, url):
    copy(base,folder)
    c,p=browser_page(browser,390)
    expect_page(p,url)
    old=dict(id="existing",source="user",name="Før",badge="MIT PRESET",tags=["child","indoor"],
             baseProfileId="children-playing-indoor",settings=dict(shutter="1/250",iso="Auto"))
    p.evaluate("""async data=>{
      localStorage.setItem("photoAssistant.presets",JSON.stringify([data]));
      await caches.open("other-app"); await caches.open("photo-assistant-core-%2Felse%2F-v0.33.0");
    }""",old)
    old_cache = next(k for k in p.evaluate("caches.keys()")
                     if k == "photo-assistant-core-v0.32.1" or any(f"%2Ffoto%2F-v{version}-" in k for version in ("0.33.0","0.33.1","0.33.2","0.33.3","0.34.0")))
    copy(root,folder)
    os.utime(folder/"service-worker.js")
    p.evaluate("navigator.serviceWorker.ready.then(r=>r.update()).then(()=>true)")
    p.evaluate("""async()=>{
      const until=Date.now()+15000;
      while(Date.now()<until){
        if((await navigator.serviceWorker.getRegistration())?.waiting) return;
        await new Promise(resolve=>setTimeout(resolve,80));
      }
      throw new Error("Updated worker never finished installing");
    }""")
    p.close()
    p=c.new_page()
    # Reopen after activation, without racing a navigation into the old worker.
    p.goto(url.rsplit("foto/",1)[0])
    p.evaluate("""async oldCache=> {
      const until=Date.now()+15000;
      while(Date.now()<until){
        const r=await navigator.serviceWorker.getRegistration('foto/');
        const keys=await caches.keys();
        if(r?.active?.state==='activated' && !r.waiting && !r.installing &&
           !keys.includes(oldCache) && keys.some(n=>n.includes('%2Ffoto%2F-v0.34.1'))) return;
        await new Promise(resolve=>setTimeout(resolve,80));
      }
      throw new Error("Updated worker never took over");
    }""", old_cache)
    p.goto(url)
    keys=p.evaluate('caches.keys()')
    assert all(k in keys for k in ["other-app","photo-assistant-core-%2Felse%2F-v0.33.0"]),keys
    c.set_offline(True)
    p.reload()
    p.wait_for_selector("#search-input")
    assert p.locator('h1').inner_text()=='Fotohjælper'
    assert p.locator('[data-add-tags=christmas]').count()==1
    assert p.evaluate("innerWidth===390")
    p.locator("[data-view=presets]").click()
    assert "Før" in p.locator("#content").inner_text()
    assert p.evaluate('JSON.parse(localStorage.getItem("photoAssistant.presets"))')==[old]
    print(f"{old_cache} → 0.34.1 · cache isolation and preset unchanged · OK")
    c.close()


if __name__=="__main__":
    with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
        directory=Path(tmp)
        local=directory/"foto"
        local.mkdir()
        copy(root,local)
        server=ThreadingHTTPServer(("127.0.0.1",0),partial(Quiet,directory=tmp))
        Thread(target=server.serve_forever,daemon=True).start()
        url=f"http://127.0.0.1:{server.server_port}/foto/"
        browser=pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"),args=["--enable-unsafe-swiftshader"])
        print("Chromium",browser.version,flush=True)
        for width in [390,320,1440]:
            test_current(browser,width,url)
        if len(sys.argv)>1:
            migrate(browser,local,Path(sys.argv[1]),url)
        assert not errors,errors
        browser.close()
        server.shutdown()
