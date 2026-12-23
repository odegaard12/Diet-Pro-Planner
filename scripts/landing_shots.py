"""Take the pictures of the presentation page (landing/img/) from the demo, so they always show the real app with invented data.

    python scripts/build_demo.py site && python scripts/landing_shots.py site && python scripts/build_demo.py site

Needs Playwright with Chromium; it is not a dependency of the app.
"""
import functools
import http.server
import io
import sys
import threading
from pathlib import Path

from PIL import Image
from playwright.sync_api import sync_playwright

SITE, OUT = Path(sys.argv[1] if len(sys.argv) > 1 else "site").resolve(), Path(__file__).resolve().parents[1] / "landing" / "img"
TAB = "n => [...document.querySelectorAll('#view button')].find(b => b.textContent.trim() === n).click()"


class Server(http.server.ThreadingHTTPServer):
    request_queue_size = 128  # the browser asks for every file at once


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def main() -> None:
    server = Server(("127.0.0.1", 0), functools.partial(Quiet, directory=str(SITE)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    url = f"http://127.0.0.1:{server.server_port}/demo/"
    OUT.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as p:
        browser = p.chromium.launch()

        def page(width: int, height: int, scale: int, phone: bool):
            pg = browser.new_context(viewport={"width": width, "height": height}, device_scale_factor=scale, is_mobile=phone, has_touch=phone,
                                     locale="es-ES", timezone_id="Europe/Madrid", reduced_motion="reduce").new_page()
            pg.goto(url)
            pg.wait_for_selector(".balance-big")
            pg.add_style_tag(content=".demo-note{display:none}")
            return pg

        def shot(pg, name: str, quality: int = 82, **clip) -> None:
            pg.wait_for_timeout(700)
            Image.open(io.BytesIO(pg.screenshot(**clip))).convert("RGB").save(OUT / f"{name}.webp", quality=quality, method=6)

        pg = page(390, 700, 2, True)
        shot(pg, "hoy")
        for name, go in (("peso", "progress"), ("comida", "register"), ("cena", "plan"), ("deporte", "sport")):
            pg.evaluate(f"go('{go}')")
            if name == "comida":
                pg.wait_for_timeout(300)
                pg.fill("#foodSearch", "pollo 150")
            shot(pg, name)
        pg.evaluate("go('plan')")
        pg.wait_for_timeout(500)
        pg.evaluate(TAB, "Compra")
        shot(pg, "compra")
        pg.evaluate("go('templates')")
        pg.wait_for_selector("#tplList .tpl-row")
        pg.get_by_label("Buscar").first.fill("salmón a la plancha")
        pg.wait_for_timeout(300)
        pg.locator("#tplList .tpl-row").first.click()
        pg.wait_for_timeout(400)
        pg.evaluate("window.scrollTo(0, [...document.querySelectorAll('#view ol')].find(o => o.offsetParent).getBoundingClientRect().top + scrollY - 150)")
        shot(pg, "receta")
        half = page(700, 900, 2, False)
        for name, go, sel, tall in (("recorte-peso", "progress", "article:has(#pgWeight)", 400), ("recorte-despensa", "pantry", "#pantryList", 330), ("recorte-deporte", "sport", "#view", 430)):
            half.evaluate(f"go('{go}')")
            half.wait_for_timeout(700)
            half.evaluate("s => document.querySelector(s).scrollIntoView()", sel)
            half.evaluate("scrollBy(0, -90)")
            box = half.locator(sel).first.bounding_box()
            shot(half, name, clip={"x": box["x"] - 16, "y": box["y"] - 12, "width": box["width"] + 32, "height": min(tall, box["height"] + 24)})
        wide = page(1440, 860, 1, False)
        wide.evaluate("go('progress')")
        shot(wide, "pc", 80)
        card = page(1200, 630, 1, False)
        card.goto(url.replace("demo/", ""))
        card.wait_for_timeout(3500)
        card.screenshot(path=str(OUT / "portada.png"))
        browser.close()
    server.shutdown()
    print({f.name: f.stat().st_size // 1024 for f in sorted(OUT.iterdir())})


if __name__ == "__main__":
    main()
