"""Optional UX regression: python qa/swap-impact-browser.py with Playwright + Chromium.
No external requests. The browser uses a clean context and synthetic, unbranded records.
"""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
import re
from threading import Thread
import time
from urllib.parse import urlparse

from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
A, B, C, D = "2000000000015", "2000000000022", "2000000000039", "2000000000046"


class Static(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def log_message(self, *_):
        pass


def drink(code, name, sugars, salt):
    return {
        "code": code, "product_name": name, "brands": "Example",
        "categories_tags": ["en:beverages", "en:sodas", "en:colas"],
        "nutrition_data_per": "100ml", "serving_size": "250 ml", "quantity": "500 ml",
        "last_modified_t": int(time.time()) - 86400,
        "ingredients_text": "Carbonated water, sugar, citric acid, natural flavour",
        "nutriments": {
            "energy-kcal_100g": sugars * 4, "carbohydrates_100g": sugars,
            "sugars_100g": sugars, "salt_100g": salt, "fat_100g": 0,
            "saturated-fat_100g": 0, "proteins_100g": 0
        },
    }


products = {
    A: drink(A, "Example Cola Classic", 12, .01),
    B: drink(B, "Example Cola Light", 2, .04),
    C: drink(C, "Example Cola Zero", 0, .02),
}
products[D] = drink(D, "Example Cola Label Incomplete", 3, .04)
del products[D]["nutriments"]["sugars_100g"]
products[C]["ingredients_text"] = "Ingredients: water, milk"
products[C]["allergens_tags"] = ["en:milk"]
lookups, errors = [], []


def intercept(route):
    url = urlparse(route.request.url)
    if url.hostname != "127.0.0.1":
        return route.abort()
    if url.path.startswith("/api/product/"):
        code = url.path.split("/")[-1]
        lookups.append(code)
        if code not in products:
            return route.fulfill(status=404, json={"status": 0})
        return route.fulfill(json={
            "status": 1, "product": products[code], "fetchedAt": round(time.time() * 1000)
        })
    if url.path.startswith("/api/"):
        return route.fulfill(json={"items": [], "products": []})
    if url.path.startswith("/compare/"):
        return route.fulfill(path=ROOT / "index.html", content_type="text/html")
    return route.continue_()


def verify_panel(page, panel):
    expect(panel.locator(".fsi-graph")).to_be_visible()
    expect(panel.locator(".fsi-sugars .fsi-level")).to_have_text(["High", "Low"])
    panel.locator(".fsi-portion summary").click()
    amount, times = panel.locator("input").all()
    expect(amount).to_have_value("250")
    amount.fill("500")
    times.fill("3")
    expect(panel.locator(".fsi-delta")).to_have_text(["21.43 g", "150 g", "642.86 g"])
    expect(panel.locator(".fsi-metric-foot")).to_contain_text("50 g less")
    expect(panel.locator(".fsi-tradeoffs .fsi-tone-tradeoff")).to_contain_text("0.45 g more")
    expect(panel.locator(".fsi-live")).to_contain_text("150 g less")
    expect(panel.locator(".fsi-live")).to_contain_text("83% less than current")
    expect(panel.locator(".fsi-band-ribbon")).to_contain_text("High")
    expect(panel.locator(".fsi-band-ribbon")).to_contain_text("Low")
    expect(panel.locator(".fsi-y-axis span").last).to_have_text("0")
    expect(panel.locator(".fsi-chart")).to_have_attribute("aria-label", "Projected totals by day (g). Avg. day: Current 25.71 g, Alternative 4.29 g. 7 days: Current 180 g, Alternative 30 g. 30 days: Current 771.43 g, Alternative 128.57 g")
    for width in [320, 390, 1040]:
        page.set_viewport_size({"width": width, "height": 850})
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        assert panel.evaluate("""p => [...p.querySelectorAll('input, button, .fsi-graph, .fsi-axis span, .fsi-sugars, .fsi-periods')]
            .every(e => e.scrollWidth <= e.clientWidth+1 && e.getBoundingClientRect().right <= innerWidth+1)""")
        assert panel.locator(".fsi-title").evaluate("e => e.offsetHeight > 10")
    day = panel.locator('[data-horizon="day"]')
    day.click()
    expect(day).to_have_attribute("aria-pressed", "true")
    expect(panel.locator(".fsi-live")).to_contain_text("21.43 g less")
    expect(panel.locator(".fsi-x-axis span").last).to_have_text("30")
    month = panel.locator('[data-horizon="month"]')
    month.click()
    expect(panel.locator(".fsi-live")).to_contain_text("642.86 g less")
    expect(panel.locator(".fsi-y-axis span").first).to_have_text("800")
    week = panel.locator('[data-horizon="week"]')
    week.focus()
    week.press("Space")
    expect(week).to_be_focused()
    expect(week).to_have_attribute("aria-pressed", "true")
    expect(panel.locator(".fsi-legend-row strong")).to_have_text(["180 g", "30 g"])
    panel.locator(".fsi-choose").select_option("salt")
    expect(panel.locator(".fsi-live")).to_contain_text("0.45 g more")
    panel.locator(".fsi-reverse").click()
    expect(panel.locator(".fsi-live")).to_contain_text("0.45 g less")
    panel.locator(".fsi-choose").select_option("sugars")
    expect(panel.locator(".fsi-live")).to_contain_text("150 g more")
    panel.locator(".fsi-input").nth(1).fill("2.5")
    expect(panel.locator(".fsi-chart")).to_have_count(0)
    expect(panel.locator(".fsi-empty")).to_contain_text("whole occasions")
    panel.locator(".fsi-input").nth(1).fill("7")
    expect(panel.locator(".fsi-chart")).to_be_visible()
    panel.locator(".fsi-choose").select_option("protein")
    expect(panel.locator(".fsi-overlap")).to_have_text("Both totals are zero")
    expect(panel.locator(".fsi-live")).to_contain_text("No change")
    expect(panel.locator(".fsi-delta")).to_have_text(["0 g"]*3)
    assert "undefined" not in panel.inner_text()


def run(browser, url):
    context = browser.new_context(viewport={"width": 390, "height": 844},
                                  service_workers="block", locale="en-GB")
    context.route("**/*", intercept)
    page = context.new_page()
    page.on("pageerror", lambda err: errors.append(err.stack or str(err)))
    page.goto(f"{url}#/compare/{A}/{B}")
    panel = page.locator(".fsi-direct .fsi-panel")
    verify_panel(page, panel)
    assert sorted(lookups) == [A, B], lookups
    print("PASS: direct compare, no redundant lookups, 320/390/1040, keyboard and reverse")
    page.goto(f"{url}compare/{A}/{B}")
    expect(panel.locator(".fsi-graph")).to_be_visible()
    page.set_viewport_size({"width": 320, "height": 740})
    page.evaluate("""pins => {
       localStorage.setItem('foodscan:compare:v98', JSON.stringify(pins));
       dispatchEvent(new StorageEvent('storage', {key:'foodscan:compare:v98'}));
    }""", [{"barcode": code, "name": item["product_name"]} for code, item in products.items() if code != D])
    page.locator("[data-fs98-open-cmp]").click()
    modal = page.locator("#fs98-modal")
    expect(modal.locator(".fsi-graph")).to_be_visible()
    modal.locator(".fsi-pairs").select_option(index=2)
    expect(modal.locator(".fsi-name")).to_have_text(["Example Cola Light", "Example Cola Zero"])
    expect(modal.locator(".fsi-legend-row strong").last).to_have_text("0 g")
    assert modal.locator(".fs98-modal__box").evaluate("b=>b.scrollWidth <= b.clientWidth+1")
    page.keyboard.press("Escape")
    expect(modal).to_be_hidden()
    expect(page.locator("[data-fs98-open-cmp]")).to_be_focused()
    print("PASS: shared path, three pins, zero and modal focus")
    page.goto(f"{url}#/compare/{A}/{C}")
    expect(panel.locator(".fsi-graph")).to_be_visible()
    page.evaluate("""() => {
       localStorage.setItem('fs13:profile', JSON.stringify({avoids:['milk'],language:'en'}));
       dispatchEvent(new StorageEvent('storage', {key:'fs13:profile'}));
    }""")
    expect(panel).to_contain_text("comparison is withheld")
    expect(panel.locator(".fsi-graph")).to_have_count(0)
    page.evaluate("""() => {
       localStorage.setItem('fs13:profile', JSON.stringify({language:'el'}));
       dispatchEvent(new StorageEvent('storage', {key:'fs13:profile'}));
    }""")
    expect(panel.locator(".fsi-graph")).to_be_visible()
    expect(panel.locator(".fsi-title")).to_contain_text("Τι αλλάζει")
    assert "undefined" not in panel.inner_text()
    print("PASS: profile change blocks dairy, Greek rendering")
    page.evaluate("""() => {
       localStorage.setItem('fs13:profile', JSON.stringify({language:'en'}));
       dispatchEvent(new StorageEvent('storage', {key:'fs13:profile'}));
    }""")
    page.goto(f"{url}#/compare/{A}/{D}")
    expect(panel.locator(".fsi-empty")).to_contain_text("Not enough label data")
    expect(panel.locator(".fsi-chart")).to_have_count(0)
    expect(panel.locator(".fsi-sugars")).to_contain_text("Not reported")
    panel.locator(".fsi-choose").select_option("salt")
    expect(panel.locator(".fsi-chart")).to_be_visible()
    print("PASS: absent sugar is not zero; known salt still works")

    assert not errors, errors
    context.close()


def journey(browser, url):
    """Check first useful action, keyboard entry, the product handoff, and saved tools."""
    context = browser.new_context(viewport={"width": 390, "height": 844},
                                  service_workers="block", locale="en-GB")
    context.route("**/*", intercept)
    page = context.new_page()
    issues = []
    page.on("pageerror", lambda e: issues.append(e.stack or str(e)))
    shots = os.environ.get("FOODSCAN_SHOT_DIR")
    def capture(name):
        if shots:
            page.screenshot(path=Path(shots)/f"FoodScan-{name}.png")
    page.goto(url)
    expect(page.get_by_role("heading", name="What’s in this food?", exact=True)).to_be_visible()
    scan_button = page.get_by_role("button", name="Scan barcode", exact=True)
    expect(scan_button).to_be_visible()
    expect(page.locator(".fsj-home .fsj-fold[data-group=log]")).not_to_have_attribute("open", "")
    assert scan_button.bounding_box()["y"] < 340
    capture("Start")
    scan_button.click()
    expect(page.locator("#manual")).to_be_visible()
    expect(page.get_by_role("button", name="Upload photo", exact=True)).to_be_visible()
    page.locator("#digits").fill(A)
    page.locator("#digits").press("Enter")
    expect(page.get_by_role("heading", name="Example Cola Classic", exact=True)).to_be_visible()
    product = page.locator(".fsj-report")
    expect(product.locator(".fsj-key-sugar")).to_contain_text("12 g total sugars")
    expect(product.locator(".fsj-fold[data-group=allergens] > summary")).to_be_visible()
    capture("Label")
    hero_height = product.locator(".hero").bounding_box()["height"]
    print(f"Product label block: {round(hero_height)} px on the sample at 390 px", flush=True)
    assert hero_height < 650, hero_height
    assert product.locator(".fsi-panel").count() == 0, "don't auto-expand alternative charts"
    # Use the same native compare handler (it may show a chooser when there are pins).
    trigger = product.locator(".fsj-product-next:visible")
    if trigger.count() == 1:
        trigger.click()
    else:
        product.get_by_role("button", name="Compare two products", exact=True).click()
    chooser = page.get_by_role("button", name="Scan second product", exact=True)
    if chooser.count() == 1:
        chooser.click()
    expect(page.locator("#manual")).to_be_visible()
    page.locator("#digits").fill(B)
    page.locator("#digits").press("Enter")
    panel = page.locator(".fsi-direct .fsi-panel")
    expect(panel.get_by_role("img", name=re.compile("Projected totals by day"))).to_be_visible(timeout=9000)
    expect(panel.locator(".fsi-delta")).to_have_count(3)
    expect(panel.locator(".fsi-portion summary")).to_be_visible()
    assert not panel.locator(".fsi-portion").get_attribute("open") == ""
    capture("Compare")
    for width in [320, 390, 1280]:
        page.set_viewport_size({"width":width, "height":844})
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.goto(url)
    query=page.get_by_role("searchbox",name="Barcode or product name",exact=True)
    expect(query).to_be_visible()
    query.fill(B)
    query.press("Enter")
    expect(page.get_by_role("heading", name="Example Cola Light", exact=True)).to_be_visible()
    page.goto(url+"#/me")
    expect(page.get_by_role("heading", name="Settings", exact=True)).to_be_visible()
    tools = page.get_by_role("navigation", name="FoodScan tools")
    for name in ["My foods","Find prices","Take the tour"]:
        expect(tools.get_by_role("link",name=name,exact=True)).to_be_visible()
    expect(page.get_by_role("heading",name="My rules",exact=True)).to_be_visible()
    assert not issues, issues
    print("PASS: home → camera fallback → product → second scan → comparison; lookup and settings preserved")
    context.close()


if __name__ == "__main__":
    with ThreadingHTTPServer(("127.0.0.1", 0), Static) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        chromium = pw.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH"))
        try:
            url = f"http://127.0.0.1:{server.server_port}/"
            run(chromium, url)
            journey(chromium, url)
        finally:
            chromium.close()
            server.shutdown()
