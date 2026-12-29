"""Exercise the release HTML with live UI typing, clicks and explicit constraints."""
import argparse
import json
import os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

parser=argparse.ArgumentParser()
parser.add_argument("html",type=Path)
parser.add_argument("--engine",choices=("chromium","webkit"),required=True)
parser.add_argument("--output",type=Path,required=True)
args=parser.parse_args()

cases=[
    ("stjerner uden at bruge stativ","stars-wide-field","Der skal fast støtte til"),
    ("stjerner intet stativ","stars-wide-field","Der skal fast støtte til"),
    ("stjerner uden mit stativ","stars-wide-field","Der skal fast støtte til"),
    ("vandfald uden brug af nd-filter","waterfall-long-exposure",None),
    ("vandfald ikke stativ","waterfall-frozen-motion",None),
    ("børn leger uden blitz med blitz",None,"både om blitz og om at undvære"),
    ("hest","wildlife-land-observe",None),
    ("guitarist","performer-on-stage",None),
    ("juleaften løb sigma uden blitz","children-playing-indoor","1/500"),
    ("tog i fart tæt på på tværs","train-passing-day","1/1600"),
    ("mad i stearinlys uden blitz","food-candlelight","1/80"),
    ("snefnug i luften håndholdt","snowflakes-frozen",None),
    ("makro insekt 70-300","insect-tele-close-up","70-300"),
    ("arkitektur tele langt væk","architecture-tele-detail","Søgerens tid"),
    ("koncert LED i svagt lys 70-300 uden blitz","stage-led-far","EV5"),
    ("lysende bygninger om natten håndholdt","architecture-lit-handheld","1/80"),
    ("børn ved vinduet i dagslys uden blitz","child-window-daylight","1/200"),
    ("bryllup i kirke uden blitz uden stativ","church-wedding-handheld","1/160"),
    ("min far på stranden i modlys","beach-portrait-daylight",None),
    ("vinden blæser ved havet","coast-wind-handheld","1/500"),
    ("portræt i modlys i stærk sol med blitz","portrait-backlight-fill","f/11"),
    ("portræt i modlys i stærk sol HSS","portrait-sun-hss","1/2000"),
]
journeys=[
    ("hund dagslys",["running"],["tripod"]),
    ("hest",["daylight"],[]),
    ("mad ved stearinlys",["no-flash"],[]),
    ("fisk",["aquarium"],[]),
    ("koncert LED i svagt lys 70-300 uden blitz",[],["flash","wireless-flash"]),
    ("arkitektur om natten håndholdt",[],["tripod"]),
    ("gruppe indendørs flere rækker uden blitz",[],["flash","one-row"]),
]

def enter(page,text):
    clear(page)
    search=page.locator("#search-input")
    search.fill(text)
    search.press("Enter")

def clear(page):
    page.locator("[data-action=clear-tags]").first.click() if page.locator("[data-action=clear-tags]").count() else page.locator("#search-input").fill("")

def options(page,attr):
    return page.locator(f"[{attr}]").evaluate_all("(nodes,attr)=>nodes.map(e=>e.getAttribute(attr))",attr)

def top(page):
    return page.locator(".result-card [data-open-result]").first

def click(button,mobile):
    button.tap() if mobile else button.click()

observed=[]
failures=[]
with sync_playwright() as pw:
    engine=getattr(pw,args.engine)
    browser=engine.launch(executable_path=os.environ.get("CHROMIUM_PATH") if args.engine=="chromium" else engine.executable_path)
    for width in (390,1440):
        mobile=width==390
        context=browser.new_context(viewport={"width":width,"height":844},has_touch=mobile,is_mobile=mobile)
        page=context.new_page()
        page.set_default_timeout(4000)
        requests=[]
        page.on("request",lambda request:requests.append(request.url) if request.url.startswith(("https:","http:")) else None)
        page.goto(args.html.resolve().as_uri())
        page.locator("#search-input").wait_for()
        for query,guide,check in cases:
            try:
                enter(page,query)
                assert (top(page).get_attribute("data-open-result") if top(page).count() else None)==guide
                if check=="EV5":
                    top(page).click()
                    expect(page.locator("#content")).to_contain_text(check)
                    page.locator("[data-action=back-home]").click()
                elif check:
                    expect(page.locator("#content")).to_contain_text(check)
                assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
                observed.append({"width":width,"query":query,"guide":guide})
            except Exception as e:
                failures.append({"width":width,"query":query,"guide":guide,"actual":top(page).get_attribute("data-open-result") if top(page).count() else None,"error":str(e)[:400]})
        for query,next_tags,forbidden in journeys:
            try:
                enter(page,query)
                original=options(page,"data-remove-tag")
                offered=options(page,"data-add-tags")
                assert set(next_tags)<=set(offered),(next_tags,offered)
                for target in offered:
                    enter(page,query)
                    button=page.locator(f"[data-add-tags='{target}']").first
                    conditional="ét valg mere" in button.inner_text()
                    click(button,mobile)
                    active=options(page,"data-remove-tag")
                    assert set(active)==set(original)|{target}
                    if conditional:
                        assert options(page,"data-add-tags")
                    else:
                        expect(top(page)).to_be_visible()
                        expect(page.locator(".result-card").first.locator(".field-check-blocked")).to_have_count(0)
                    click(page.locator(f"[data-remove-tag='{target}']").first,mobile)
                    assert set(options(page,"data-remove-tag"))==set(original)
                    assert target in options(page,"data-add-tags")
                    observed.append({"width":width,"query":query,"click":target,"conditional":conditional})
                if query=="hund dagslys":
                    click(page.locator("[data-add-tags=running]").first,mobile)
                assert not set(forbidden)&set(options(page,"data-add-tags"))
            except Exception as e:
                failures.append({"width":width,"query":query,"error":str(e)[:400]})
        assert not requests,requests
        context.close()
    browser.close()
args.output.write_text(json.dumps({"engine":args.engine,"browser":browser.version,"observed":observed,"failures":failures},ensure_ascii=False,indent=2)+"\n")
print(args.engine,len(observed),"UI-kontroller",len(failures),"fejl")
if failures: raise SystemExit(1)
