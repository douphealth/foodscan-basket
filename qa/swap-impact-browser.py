"""Optional UX regression: python qa/swap-impact-browser.py with Playwright + Chromium.
No external requests. The browser uses a clean context and synthetic, unbranded records.
"""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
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

    def handle(self):
        try:
            super().handle()
        except (BrokenPipeError, ConnectionResetError):
            pass  # The app can cancel an in-flight static load during navigation.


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


def product_extension(browser, url):
    """Provide one already-eligible native aisle result; verify the new placement and chart."""
    context = browser.new_context(viewport={"width": 390, "height": 844},
                                  service_workers="block", locale="en-GB")
    context.route("**/*", intercept)
    page = context.new_page()
    issues = []
    page.on("pageerror", lambda err: issues.append(err.stack or str(err)))
    page.goto(f"{url}#/p/{A}")
    expect(page.get_by_role("heading", name="Example Cola Classic", exact=True)).to_be_visible()
    extension = page.locator(".report__main > .hero + .fsi-product-switch")
    expect(extension.get_by_role("heading", name="What changes if you switch?", exact=True)).to_be_visible()
    # Wait until the initial native aisle result has settled before injecting
    # a deterministic, already-ranked candidate for the expected math.
    extension.scroll_into_view_if_needed()
    expect(extension.locator('.fsi-panel .fsi-chart')).to_be_visible(timeout=12000)
    page.evaluate("""code => {
      const section = document.createElement('section');
      section.className = 'card--swap';
      const link = document.createElement('a');
      link.className = 'swap__link'; link.href = '#/p/'+code; link.textContent = 'Same aisle';
      section.append(link); document.querySelector('#alt').replaceChildren(section);
    }""", B)
    extension.scroll_into_view_if_needed()
    panel = extension.locator(".fsi-panel")
    expect(panel.locator(".fsi-chart")).to_be_visible(timeout=9000)
    expect(panel.locator(".fsi-name")).to_have_text(["Example Cola Classic", "Example Cola Light"])
    expect(page.locator(".fsi-product-switch")).to_have_count(1)
    expect(page.locator("#alt .fsi-slot")).to_have_count(0)
    expect(panel.locator(".fsi-digest-card").first).to_contain_text("175 g less")
    expect(panel.locator(".fsi-digest-counter")).to_contain_text("0.53 g more")
    expect(panel.locator(".fsi-early-caution")).to_contain_text("allergens")
    expect(panel.get_by_role("link", name="Open full comparison", exact=True)).to_have_count(1)
    panel.locator(".fsi-portion summary").click()
    panel.locator(".fsi-input").first.fill("500")
    panel.locator(".fsi-input").nth(1).fill("3")
    panel.locator('[data-horizon="month"]').press("Enter")
    expect(panel.locator(".fsi-digest-card").first).to_contain_text("642.86 g less")
    expect(panel.locator(".fsi-digest-counter")).to_contain_text("1.93 g more")
    for width in [320, 390, 1200]:
        page.set_viewport_size({"width":width, "height":844})
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        assert panel.locator(".fsi-digest").evaluate("n => n.scrollWidth <= n.clientWidth + 1")
    panel.get_by_role("link", name="Open full comparison", exact=True).click()
    expect(page.locator(".fsi-direct .fsi-panel .fsi-chart")).to_be_visible()
    assert not issues, issues
    print("PASS: one in-report swap chart; source pair, risks, input, 320/390/1200px and full comparison")
    context.close()



def label_studio(browser, url):
    """The actual native navigation, validation, photo picker and saved visit stay wired."""
    for width in (320, 390, 1200):
        ctx = browser.new_context(viewport={"width": width, "height": 850},
                                  locale="en-GB", service_workers="block", reduced_motion="reduce")
        ctx.route("**/*", intercept)
        page = ctx.new_page()
        issues = []
        page.on("pageerror", lambda err: issues.append(str(err)))
        page.goto(url)
        title = page.get_by_role("heading", name="Read the label. Know your food.", exact=True)
        expect(title).to_be_visible()
        expect(page.locator(".fs-studio + .fs98-hub")).to_be_visible()
        expect(page.locator(".fs-studio .tryrow a")).to_have_count(4)
        expect(page.locator(".fs-studio .fs-studio__workspace")).to_have_attribute("href", "#/choices")
        page.wait_for_function("""() => {const img=document.querySelector(".fs-studio img");return img.complete && img.naturalWidth > 0 && img.currentSrc.includes("editorial-groceries-");}""")
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        scan = page.locator(".fs-studio [data-act='go-scan']")
        bounds = scan.bounding_box()
        assert bounds["height"] >= 44 and bounds["y"] < 570, bounds
        present_nav = page.locator("#app > .dock a:visible" if width < 900 else "#app > .top nav a:visible")
        assert present_nav.count() == 6, present_nav.count()

        sample = page.locator(".fs-studio-example")
        if sample.locator(".stg-phone--standalone").count():
            expect(sample.get_by_role("heading", name="Try it with a real product", exact=True)).to_be_visible()
            expect(sample.get_by_role("button", name="Open the barcode scanner", exact=True)).to_be_visible()
        else:
            expect(sample.get_by_role("heading", name="Try a sample scan", exact=True)).to_be_visible()
            shutter = sample.get_by_role("button", name="Scan a barcode", exact=True)
            shutter.click(timeout=5000)
            expect(sample).to_have_attribute("data-step", "2")
            sample.get_by_role("button", name="Find a better choice", exact=True).click(timeout=5000)
            expect(sample).to_have_attribute("data-step", "3")

        field = page.locator(".fs-studio #finder #q")
        field.focus()
        assert field.evaluate("e => e.matches(':focus-visible')")
        field.fill(A)
        field.press("Enter")
        expect(page.get_by_role("heading", name="Example Cola Classic", exact=True)).to_be_visible()
        page.get_by_role("link", name="Home", exact=True).filter(visible=True).click()
        expect(title).to_be_visible()
        expect(page.locator(".fs-studio + .fs98-hub")).to_be_visible()

        scan.click()
        expect(page.locator(".scan.no-camera")).to_be_visible()
        photo = page.locator(".scan #photo")
        expect(photo).not_to_have_attribute("hidden", "")
        photo.focus()
        expect(photo).to_be_focused()
        with page.expect_file_chooser(timeout=3000):
            page.keyboard.press("Space")
        page.get_by_role("link", name="Search by name", exact=True).click()
        expect(page.get_by_role("heading", name="Search", exact=True)).to_be_visible()
        page.locator("#q").fill(A)
        page.locator("#q").press("Enter")
        expect(page.get_by_role("heading", name="Example Cola Classic", exact=True)).to_be_visible()
        assert not issues, issues
        ctx.close()
    print("PASS: Label Studio at 320/390/1200, native scan, search, sample, and keyboard photo picker")


def retry_in_report(browser, url):
    """A temporary network failure must not turn a product widget into the standalone mode."""
    context = browser.new_context(viewport={"width": 390, "height": 844}, service_workers="block", locale="en-GB")
    fail = True

    def flaky(route):
        nonlocal fail
        if urlparse(route.request.url).path == f"/api/product/{B}" and fail:
            fail = False
            return route.fulfill(status=503, json={"status": 0})
        return intercept(route)

    context.route("**/*", flaky)
    page = context.new_page()
    page.goto(f"{url}#/s/")
    expect(page.get_by_role("heading", name="Search", exact=True)).to_be_visible()
    page.evaluate("""async ([baseCode,swapCode])=>{
        const {mountImpact}=await import('/swap-impact-ui-v1.mjs');
        const panel=document.createElement('section');
        panel.id='retry-sample';document.querySelector('#view > .view > .page').append(panel);
        await mountImpact(panel,{baseCode,swapCode,local:()=>null,placement:'product'});
    }""", [A, B])
    panel = page.locator("#retry-sample")
    expect(panel).to_have_class("fsi-inline")
    panel.locator("button.fsi-confirm").press("Enter")
    expect(panel.locator(".fsi-chart")).to_be_visible()
    expect(panel.locator(".fsi-early-caution")).to_contain_text("allergens")
    expect(panel.get_by_role("link", name="Open full comparison", exact=True)).to_have_count(1)
    assert not fail
    context.close()
    print("PASS: comparison retry preserves inline formatting, caution, and full comparison link")


if __name__ == "__main__":
    with ThreadingHTTPServer(("127.0.0.1", 0), Static) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        chromium = pw.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH"))
        try:
            url = f"http://127.0.0.1:{server.server_port}/"
            run(chromium, url)
            product_extension(chromium, url)
            label_studio(chromium, url)
            retry_in_report(chromium, url)
        finally:
            chromium.close()
            server.shutdown()
