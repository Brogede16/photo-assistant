"""Browser tests against the same standalone HTML and HTTP entry points as the release."""
import argparse
import json
import os
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from subprocess import check_output
from threading import Thread
from playwright.sync_api import sync_playwright, expect

parser=argparse.ArgumentParser()
parser.add_argument("html", type=Path)
parser.add_argument("--engine", choices=("chromium","webkit"),default="chromium")
entry=parser.add_mutually_exclusive_group()
entry.add_argument("--url", help="Also test the app over local HTTP")
entry.add_argument("--server-down", action="store_true", help="Start a local server and stop it after caching")
parser.add_argument("--http-online", action="store_true", help="Keep the HTTP test online")
parser.add_argument("--skip-file", action="store_true", help="Skip the standalone runs")
parser.add_argument("--shots",type=Path)
parser.add_argument("--result",type=Path)
args=parser.parse_args()
results=[]
root=Path(__file__).resolve().parents[1]
new_tests=json.loads((root/"tests/cases-0332.json").read_text())
# The older independent field checks confirm the resolved settings before UI checks.
baseline=json.loads(check_output(["node","tests/field-audit.mjs","--json"],cwd=root))["results"]
assert all(not row["failed"] for row in baseline)
queries=[(item["query"],[item["actual"]] if item["actual"] else []) for item in baseline]
queries.extend((q,ids) for q,ids,wanted in new_tests)
current_tests=json.loads((root/"tests/cases-0333.json").read_text())
queries.extend((test["q"],test["guides"]) for test in current_tests
               if "available" not in test and "flashAvailable" not in test)
research_tests=json.loads((root/"tests/scenes-0340.json").read_text())
queries.extend((test["q"],test.get("guideAny") or ([test["guide"]] if test.get("guide") else []))
               for test in research_tests if "q" in test and "tags" not in test)
synthetic={"id":"existing","source":"user","badge":"MIT PRESET","name":"Lokalt prøvepreset",
           "settings":{"shutter":"1/250","iso":"Auto"},"tags":["child","indoor"],
           "baseProfileId":"children-playing-indoor"}
fixture="""() => {
    for (const prefix of ['photoAssistant.test80d.', 'photoAssistant.']) {
      localStorage.setItem(prefix+'theme','light');
      localStorage.setItem(prefix+'ambientEnabled','false');
    }
}"""


def set_clear(page):
    clear=page.locator("[data-action=clear-tags]")
    if clear.count():
        clear.click()
    else:
        page.locator("#search-input").fill("")


def scenario(page, q):
    set_clear(page)
    field=page.locator("#search-input")
    field.fill(q)
    field.press("Enter")
    result=page.locator(".result-card [data-open-result]")
    return result.first.get_attribute("data-open-result") if result.count() else None


def book(page, offline, width):
    expect(page.locator("[data-add-tags=child]")).to_be_visible()
    page.locator("[data-add-tags=child]").tap() if width<720 else page.locator("[data-add-tags=child]").click()
    expect(page.locator("[data-add-tags=indoor]")).to_be_visible()
    page.locator("[data-add-tags=indoor]").click()
    field=page.locator("#search-input")
    field.press_sequentially("inden")
    expect(field).to_have_value("inden")
    expect(page.locator("[data-remove-tag=child]")).to_be_visible()
    expect(page.locator("[data-remove-tag=indoor]")).to_be_visible()
    expect(page.locator("[data-add-tags=playing]")).to_be_visible()
    assert not page.locator("[data-add-tags=inside],[data-add-tags=fire],[data-add-tags=beach],[data-add-tags=forest]").count()
    assert page.locator(".result-card [data-open-result]").first.get_attribute("data-open-result") in ["child-portrait-still","children-playing-indoor"]
    if width==390 and args.shots and args.engine=="webkit" and offline:
        page.screenshot(path=str(args.shots/"webkit-inden-0340.png"),animations="disabled")
    page.locator("[data-add-tags=playing]").click()
    expect(page.locator("[data-remove-tag=playing]")).to_be_visible()
    expect(page.locator("[data-open-result=children-playing-indoor]").first).to_be_visible()
    assert not page.locator("[data-remove-tag=fire]").count()
    field.press_sequentially("uden blitz")
    field.press("Enter")
    expect(page.locator("[data-remove-tag=no-flash]")).to_be_visible()
    assert not page.locator("[data-remove-tag=flash]").count()
    page.locator(".next-step").first.click()
    expect(page.locator("#problem-output")).to_contain_text("ISO-loftet")
    expect(page.locator(".light-example summary")).to_be_visible()
    for issue in ("noise","blurry","missed-focus"):
        page.locator(f"[data-problem={issue}]").click()
        assert page.locator("#problem-output li").count()>=2
    page.locator("[data-action=back-home]").click()


def presets(page, width):
    page.locator("[data-view=presets]").click()
    assert page.locator("[data-starter]").count()==106
    assert page.locator(".starter-group").count()==16
    expect(page.get_by_text("Lokalt prøvepreset", exact=True)).to_be_visible()
    if width==390 and args.shots and args.engine=="chromium":
        page.screenshot(path=str(args.shots/"presets-0340.png"),animations="disabled")
    page.locator("[data-starter=start-3]").click()
    expect(page.locator(".hero-setting")).to_contain_text("Sigma")
    expect(page.locator(".large")).to_contain_text("f/1.8")
    expect(page.locator(".large")).to_contain_text("1/250")
    page.locator("[data-action=back-home]").click()
    expect(page.get_by_role("heading",name="Startindstillinger til dit 80D")).to_be_visible()
    page.locator("[data-starter=start-3]").click()
    page.once("dialog",lambda dlg: dlg.accept("Gemmet UX-test"))
    page.locator("[data-save-official]").click()
    expect(page.get_by_text("Gemmet UX-test",exact=True)).to_be_visible()
    page.reload()
    page.locator("[data-view=presets]").click()
    expect(page.get_by_text("Gemmet UX-test",exact=True)).to_be_visible()
    expect(page.get_by_text("Lokalt prøvepreset",exact=True)).to_be_visible()
    page.locator("[data-view=home]").click()


def special_checks(page):
    scenario(page,"Mad i modlys ved vinduet uden blitz")
    page.locator("#search-input").press("Enter")
    expect(page.locator("[data-remove-tag=backlight]")).to_be_visible()
    expect(page.locator("[data-remove-tag=window-light]")).to_be_visible()
    page.locator("[data-open-result=food-backlit-window]").first.click()
    page.get_by_text("Fotoeksempler og kilder",exact=True).click()
    expect(page.locator(".photo-sources a").first).to_be_visible()
    page.locator("[data-action=back-home]").click()
    expect(page.locator("[data-remove-tag=no-flash]")).to_be_visible()
    scenario(page,"Vandfald i direkte sol lang eksponering uden ND")
    top=page.locator(".result-card").first
    expect(top.locator("[data-field-check]")).to_contain_text("For meget lys")
    expect(top.locator(".settings-strip")).to_have_count(0)
    top.get_by_role("button",name="Se muligheder").click()
    expect(page.locator(".detail-panel [data-field-check]")).to_contain_text("EV15")
    expect(page.locator("[data-save-official]")).to_have_count(0)
    page.locator("[data-change-condition=freeze-motion]").click()
    expect(page.locator("[data-open-result=waterfall-frozen-motion]").first).to_be_visible()
    scenario(page,"Stjerner håndholdt")
    page.locator(".result-card").first.get_by_role("button",name="Se muligheder").click()
    expect(page.locator(".detail-panel [data-field-check]")).to_contain_text("fast støtte")
    page.locator("[data-action=back-home]").click()
    scenario(page,"Juleaften børn leger uden blitz")
    page.locator("[data-search-starter]").first.click()
    expect(page.locator(".dial-guide")).to_contain_text("Blitz fra")
    page.locator("[data-action=back-home]").click()


class QuietHTTP(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


def profile(browser, width, url, is_file, server=None):
    c=browser.new_context(viewport={"width":width,"height":844},
                          is_mobile=width<720,has_touch=width<720,offline=is_file and args.engine=="chromium")
    c.add_init_script(fixture)
    p=c.new_page()
    p.set_default_timeout(8000)
    errors=[]
    p.on("pageerror",lambda e:errors.append(str(e)))
    if is_file:
        p.on("request",lambda request:errors.append(request.url) if request.url.startswith(("http:","https:")) else None)
    p.goto(url)
    p.locator("#search-input").wait_for()
    if not is_file:
        p.wait_for_function("navigator.serviceWorker.controller?.state==='activated'")
    key="photoAssistant.test80d.presets" if is_file else "photoAssistant.presets"
    p.evaluate("([key,value])=>localStorage.setItem(key,JSON.stringify([value]))",[key,synthetic])
    p.reload()
    p.locator("#search-input").wait_for()
    if not is_file and not args.http_online:
        if server:
            server.shutdown()
            server.server_close()
        else:
            c.set_offline(True)
        p.goto(url+"?offline=1")
        p.locator("#search-input").wait_for()
    book(p,is_file,width)
    for q, ids in queries:
        found=scenario(p,q)
        assert found in ids if ids else found is None, (q,found,ids)
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth"),(width,q)
    special_checks(p)
    presets(p,width)
    assert not errors,errors
    mode="file" if is_file else ("HTTP online" if args.http_online else "HTTP offline")
    results.append({"engine":args.engine,"version":browser.version,"width":width,"mode":mode,
                    "queries":len(queries),"tagClicks":True,"troubleshooting":True,
                    "conditionalGuides":True,"presetCount":106,"setupCount":16,"localPresets":True})
    print(args.engine,browser.version,width,mode,len(queries),"tekstcases, tagklik, fejlfindingsknapper, 106 presets og lokalt lager",flush=True)
    c.close()


with sync_playwright() as pw:
    product=getattr(pw,args.engine)
    browser=product.launch(executable_path=os.getenv("CHROMIUM_PATH") if args.engine=="chromium" else product.executable_path)
    if not args.skip_file:
        for width in (320,390,1440):
            profile(browser,width,args.html.resolve().as_uri(),True)
    if args.url:
        profile(browser,390,args.url,False)
    if args.server_down:
        with ThreadingHTTPServer(("127.0.0.1",0),partial(QuietHTTP,directory=root)) as server:
            Thread(target=server.serve_forever,daemon=True).start()
            profile(browser,390,f"http://127.0.0.1:{server.server_port}/",False,server)
    browser.close()
if args.result:
    args.result.write_text(json.dumps(results,ensure_ascii=False,indent=2)+"\n")
