"""Download the missing product photos from Open Food Facts for foods that have a barcode.

Run it on the server, e.g. ``python dpp_fill_photos.py`` (dry run: counts only) or ``--apply``.
It asks Open Food Facts for one product at a time with a pause between calls, never overwrites a photo
that already exists and stops at ``--limit`` foods per run. Product photos there are licensed
CC BY-SA, so the app credits Open Food Facts next to them.
"""

from __future__ import annotations

import sys
import time

import dpp_db
import dpp_food_lookup as lookup
import dpp_photos
from dpp_validate import ApiError

PAUSE_S = 0.8  # polite: well under the public read limit


def image_url(code: str) -> str:
    data = lookup._get(f"https://world.openfoodfacts.org/api/v2/product/{code}", {"fields": "image_front_small_url"})
    return str((data.get("product") or {}).get("image_front_small_url") or "")


def run(apply: bool, limit: int) -> None:
    with dpp_db.connect() as db:
        rows = db.execute("SELECT id, name, barcode FROM foods WHERE barcode <> '' ORDER BY id").fetchall()
    have = dpp_photos.versions("foods")
    missing = [r for r in rows if r["id"] not in have]
    todo = missing[:limit]
    print(f"Con código de barras: {len(rows)}; ya con foto: {len(rows) - len(missing)}; a intentar ahora: {len(todo)}")
    if not apply:
        print("Simulación: no se ha descargado nada. Añade --apply.")
        return
    if not lookup.enabled():
        sys.exit("Open Food Facts está desactivado en este servidor (DPP_OFF_ENABLED).")
    ok = none = 0
    for r in todo:
        try:
            url = image_url(r["barcode"])
        except ApiError as exc:
            print("Parada:", exc)
            break
        if url and dpp_photos.save_off_image(url, int(r["id"])):
            ok += 1
        else:
            none += 1
        time.sleep(PAUSE_S)
    print(f"Fotos guardadas: {ok}; sin foto disponible: {none}.")


if __name__ == "__main__":
    limit = 600
    if "--limit" in sys.argv:
        limit = int(sys.argv[sys.argv.index("--limit") + 1])
    run("--apply" in sys.argv, limit)
