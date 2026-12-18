"""Optional mobile smoke test using Playwright and a local Chromium."""
from shutil import which

from playwright.sync_api import sync_playwright

from make_review import ROOT, render


def check(browser, width, height):
    page = browser.new_page(viewport={"width": width, "height": height},
                            is_mobile=True, has_touch=True, device_scale_factor=2)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.set_default_timeout(4000)
    html = render(ROOT / "example/screens.json")
    url = "https://review.test/"
    page.route("**/*", lambda route: route.fulfill(content_type="text/html", body=html)
               if route.request.url == url else route.abort())
    page.goto(url)
    tap = page.tap

    def hit(x, y):
        r = page.locator("#art").bounding_box()
        assert abs(r["width"] * 820 / 390 - r["height"]) < 1, r
        page.touchscreen.tap(r["x"] + r["width"] * x / 390, r["y"] + r["height"] * y / 820)

    def open_image():
        tap(".new .screen")
        assert page.is_hidden("#dock")
        hit(170, 510)

    def summary():
        tap("#end")
        tap("#showfb")
        text = page.input_value("#result")
        tap("#resume")
        return text

    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    open_image()
    tap("#mv")
    hit(190, 760)
    assert "指示保留" in summary()
    open_image()
    tap("#mv")
    hit(307, 590)
    assert page.locator("#art path").count() == 2
    assert "①のボタンを②へ移動" in summary()
    open_image()
    tap("#note")
    page.fill("#words", "見た目をそろえる")
    text = summary()
    assert "見た目をそろえる" in text and "①のボタンを②へ移動" not in text

    tap('[data-opt="1"]')
    assert "まだ選んでいません" in page.inner_text("#chosen")
    open_image()
    assert not page.locator("#art circle").count()
    tap("#pin")
    hit(95, 360)
    hit(257, 165)
    tap("#hint")
    hit(278, 757)
    assert page.locator("#art circle").count() == 3 and not page.locator("#art path").count()
    tap("#undo")
    assert page.locator("#art circle").count() == 2
    tap("#note")
    page.fill("#words", "②は説明")
    tap("#end")
    tap("#decide")
    page.fill("#memo", "確認用")
    page.reload()
    tap("#showfb")
    text = page.input_value("#result")
    for part in ["図01／A", "図01／B", "選択　B", "見た目をそろえる", "②は説明", "確認用"]:
        assert part in text, text
    assert "③" not in text
    tap("#copy")
    page.wait_for_function("document.querySelector('#copy').textContent === 'コピーしました'")
    tap("#resume")
    tap("#next")
    assert not page.locator(".old").count()
    assert page.pdf(print_background=True, prefer_css_page_size=True).startswith(b"%PDF")
    assert not errors, errors
    page.close()
    print(f"{width}x{height} OK")


if __name__ == "__main__":
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=which("chromium"))
        for size in [(390, 820), (360, 780), (412, 800)]:
            check(browser, *size)
        browser.close()
