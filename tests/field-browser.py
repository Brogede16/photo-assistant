"""Exercise the standalone HTML used for the local handoff."""
import os
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright


def search(page, query):
    if page.locator("[data-action=back-home]").count():
        page.locator("[data-action=back-home]").click()
    clear = page.locator("[data-action=clear-tags]")
    if clear.count():
        clear.click()
    field = page.locator("#search-input")
    field.fill(query)
    field.press("Enter")
    return page.locator("[data-open-result]").first


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(
        executable_path=os.getenv("CHROMIUM_PATH"), args=["--enable-unsafe-swiftshader"]
    )
    artifact = Path(sys.argv[1]).resolve()
    screenshots = Path(sys.argv[2]) if len(sys.argv)>2 else None
    for width in (320, 390, 1440):
        context = browser.new_context(
            viewport={"width":width,"height":844}, is_mobile=width<700,
            has_touch=width<700, offline=True
        )
        page = context.new_page()
        page.set_default_timeout(6000)
        page.add_init_script("""localStorage.setItem('photoAssistant.test80d.theme','light');
            localStorage.setItem('photoAssistant.test80d.ambientEnabled','false');""")
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.on("request", lambda request: errors.append(request.url) if request.url.startswith("http") else None)
        page.goto(artifact.as_uri())
        page.locator("[data-add-tags=christmas]").click()
        page.locator("[data-add-tags=child]").click()
        page.locator("[data-add-tags=playing]").click()
        assert "1/250" in page.locator(".result-card").first.inner_text()
        first = search(page,"Juleaften børn løber i stuen med 18-55 uden blitz")
        assert first.get_attribute("data-open-result") == "children-playing-indoor"
        first.click()
        assert "1/500" in page.locator(".large").inner_text()
        assert "f/3.5" in page.locator(".large").inner_text()
        page.locator("[data-problem=too-dark]").click()
        assert "ISO-loftet" in page.locator("#problem-output").inner_text()
        assert "mere lys" in page.locator("#problem-output").inner_text()
        if width==390 and screenshots:
            page.screenshot(path=screenshots/"audit-dark.png")
        search(page,"gruppeportræt udenfor i dagslys").click()
        assert "f/5.6" in page.locator(".large").inner_text()
        assert "Gruppeportræt udendørs" in page.locator(".detail-panel h2").inner_text()
        search(page,"hele familien i flere rækker indendørs med Speedlite").click()
        assert "f/5.6" in page.locator(".large").inner_text()
        page.locator("[data-problem=too-dark]").click()
        assert "430EX II" in page.locator("#problem-output").inner_text()
        search(page,"indendørs koncert på afstand 55-200 uden blitz").click()
        assert "55-200" in page.locator(".hero-setting").inner_text()
        assert "Ingen IS" in page.locator(".camera-facts").inner_text()
        search(page,"vandfald lang eksponering dagslys").click()
        assert "For meget lys" in page.locator(".detail-panel [data-field-check]").inner_text()
        search(page,"børn leger udenfor indendørs")
        assert page.get_by_text("Vælg enten et sted inde eller ude.").is_visible()
        search(page,"Av for lyst")
        assert page.get_by_text("Drej baghjulet ét lille trin mod minus.",exact=False).is_visible()
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        assert not errors, errors
        print("Standalone offline",width,"px · feltforløb bestået",flush=True)
        context.close()
    browser.close()
