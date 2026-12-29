
"""Follow each enabled suggestion through the actual standalone UI."""
import argparse
import json
import os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

p=argparse.ArgumentParser()
p.add_argument("html",type=Path)
p.add_argument("--engine",default="chromium",choices=("chromium","webkit"))
p.add_argument("--output",type=Path,required=True)
args=p.parse_args()

# Each starting point represents an input a photographer could reasonably type.
# Wide and constrained journeys deliberately exercise different facets.
paths = [
    ("barn","Børn",["indoor"]),
    ("barn-inde","Børn indendørs",["playing"]),
    ("barn-blitz","Børn leger indendørs uden blitz",[]),
    ("barn-seks","Børn leger indendørs lavt lys uden blitz med Sigma",[]),
    ("barn-portræt","Børneportræt ved vinduet i modlys uden blitz",[]),
    ("mad","Mad ved vinduet",["backlight"]),
    ("modlys","Mad i modlys ved vinduet uden blitz med 18-55",[]),
    ("gruppe","Gruppe indendørs",[]),
    ("grupperækker","Gruppe indendørs flere rækker sidelys uden blitz",[]),
    ("led","Koncert røde LED tæt på uden blitz Sigma",[]),
    ("tele","Fugl i flugt i dagslys med 55-200",[]),
    ("akvarium","Fisk i akvarium gennem glas uden blitz",[]),
    ("vandfald","Vandfald i skoven med ND lang eksponering stativ",[]),
    ("stjerner","Stjerner uden stativ",[]),
    ("nat","Bygning i byen om natten med stativ",[]),
    ("skiløb","Skiløb i tåge med 70-300",[]),
    ("tog","Tog i fart udefra i dagslys med 18-55",[]),
]

def start(page, query):
    btn=page.locator("[data-action=clear-tags]")
    if btn.count():
        btn.click()
    search=page.locator("#search-input")
    search.fill(query)
    search.press("Enter")
    expect(page.locator("[data-remove-tag]").first).to_be_visible()

def ids(page,attribute):
    return page.locator(f"[{attribute}]").evaluate_all("(els,attr)=>els.map(e=>e.getAttribute(attr))",attribute)

def assert_usable(page, hint):
    top=page.locator(".result-card").first
    expect(top.locator(".settings-strip")).to_be_visible()
    expect(top.locator(".field-check-blocked")).to_have_count(0)
    assert not top.locator("[data-open-result]").first.inner_text().startswith("Se muligheder"),hint
    return top.locator("[data-open-result]").first.get_attribute("data-open-result")

observations=[]
with sync_playwright() as pw:
    engine=getattr(pw,args.engine)
    browser=engine.launch(executable_path=os.getenv("CHROMIUM_PATH") if args.engine=="chromium" else engine.executable_path)
    for width in (390,1440):
        ctx=browser.new_context(viewport={"width":width,"height":844},
                                has_touch=width==390,is_mobile=width==390,offline=args.engine=="chromium")
        page=ctx.new_page()
        page.goto(args.html.resolve().as_uri())
        page.set_default_timeout(7000)
        for name,query,must_show in paths:
            start(page,query)
            initial=ids(page,"data-remove-tag")
            choices=ids(page,"data-add-tags")
            switches=ids(page,"data-switch-tag")
            assert set(must_show)<=set(choices),(name,must_show,choices)
            outcomes=[]
            for attr, targets in [("data-add-tags",choices),("data-switch-tag",switches)]:
                for target in targets:
                    start(page,query)
                    button=page.locator(f"[{attr}='{target}']").first
                    button.tap() if width==390 else button.click()
                    active=ids(page,"data-remove-tag")
                    assert target in active,(name,attr,target,active)
                    if attr=="data-add-tags":
                        assert set(initial)<set(active),(name,attr,target,initial,active)
                        for restriction in ["no-flash","no-nd","no-tripod"]:
                            if restriction in initial: assert restriction in active
                    else:
                        assert len(active)==len(initial) and len(set(initial)-set(active))==1
                    guide=assert_usable(page,(name,attr,target,active))
                    outcomes.append({"option":target,"switch":attr=="data-switch-tag","guide":guide,"resultTags":active})
            observations.append({"width":width,"path":name,"query":query,"initial":initial,"paths":outcomes})
        start(page,"Børn leger indendørs uden blitz")
        page.locator("#search-input").fill("med blitz")
        page.locator("#search-input").press("Enter")
        expect(page.locator("[data-remove-tag=no-flash]")).to_be_visible()
        expect(page.locator("[data-remove-tag=flash]")).to_have_count(0)
        page.locator("[data-remove-tag=no-flash]").click()
        # Removing the conflicting chip makes the still-visible text eligible for confirmation.
        expect(page.locator("#search-input")).to_have_value("med blitz")
        page.locator("#search-input").press("Enter")
        expect(page.locator("[data-remove-tag=flash]")).to_be_visible()
        assert_usable(page,"flash after deleting its restriction and confirming the text")
        print(args.engine,browser.version,width,"alle aktive valg afprøvet",flush=True)
        ctx.close()
    browser.close()
args.output.write_text(json.dumps(observations,ensure_ascii=False,indent=2)+"\n")
print(sum(len(row["paths"]) for row in observations),"verificerede klik",flush=True)
