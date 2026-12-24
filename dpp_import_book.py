"""Import recipes from a private, prepared folder (kept only on the server, never in the repo).

Folder layout (all produced beforehand and reviewed by a person):
  recetas.json, recetas_final.json, alimentos_nuevos_final.json, fotos/NN.jpg

Usage:  python dpp_import_book.py <folder>            # dry run: prints what would happen
        python dpp_import_book.py <folder> --apply    # writes foods, recipes and photos

Each recipe keeps its source (publisher, title, year, link) in its payload so the app can show it,
and the book's own kcal figure next to the calculated one. Recipes the review marked "dudosa" are skipped.
"""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path

import dpp_config as config
import dpp_db
import dpp_photos
from dpp_recipes import CATEGORIES

SOURCE = {
    "publisher": "Ministerio de Consumo (España)",
    "title": "Comida rápida, barata y saludable",
    "year": 2021,
    "url": "https://www.consumo.gob.es/sites/consumo.gob.es/files/V2_PDF_RECETARIO.pdf",
}
CATEGORY_MAP = {"snack": "merienda", "comida": "comida", "postre": "postre"}
ACCEPTED = {"ok", "discrepancia_libro"}


def _load(folder: Path, name: str):
    return json.loads((folder / name).read_text(encoding="utf-8"))


def _guide(recipe: dict) -> dict:
    steps = [re.sub(r"^\s*\d+[.)]\s*", "", str(s)).strip() for s in recipe.get("steps", []) if str(s).strip()]
    minutes = recipe.get("time_min")
    return {"raciones": 1, "tiempo_min": int(minutes) if isinstance(minutes, (int, float)) and 0 < minutes <= 240 else 30,
            "dificultad": "fácil", "pasos": steps,
            "consejo": "Las cantidades están divididas a 1 ración (el libro original es para 2 personas).",
            "pesos": "crudo"}


def prepare(folder: Path) -> tuple[list[dict], list[dict], list[str]]:
    recipes = _load(folder, "recetas.json")
    final = {int(r["n"]): r for r in _load(folder, "recetas_final.json")}
    foods = _load(folder, "alimentos_nuevos_final.json")
    chosen, skipped = [], []
    for idx, recipe in enumerate(recipes, start=1):
        review = final.get(idx, {})
        if review.get("estado") not in ACCEPTED:
            skipped.append(f"{recipe['name']} ({review.get('estado', 'sin revisar')})")
            continue
        category = CATEGORY_MAP.get(recipe.get("category"), "comida")
        if category not in CATEGORIES:
            category = "comida"
        chosen.append({"n": idx, "name": recipe["name"], "category": category, "recipe": recipe, "review": review})
    return chosen, foods, skipped


def run(folder: Path, apply: bool) -> None:
    chosen, foods, skipped = prepare(folder)
    print(f"Recetas a importar: {len(chosen)}; omitidas: {len(skipped)}")
    for s in skipped:
        print("  omitida:", s)
    if not apply:
        print("Simulación: no se ha escrito nada. Añade --apply para importar.")
        return
    config.ensure_dirs()
    with dpp_db.connect() as db:
        have_foods = {row[0].strip().lower() for row in db.execute("SELECT name FROM foods")}
        cols = {row[1] for row in db.execute("PRAGMA table_info(foods)")}
        for f in foods:
            if f["name"].strip().lower() in have_foods:
                continue
            note = f"{f.get('fuente') or 'sin fuente'}" + (" · SIN VERIFICAR" if f.get("verificar") else "")
            data = {"name": f["name"], "brand": "Genérico (aprox.)", "kcal": f.get("kcal") or 0, "protein": f.get("protein") or 0,
                    "carbs": f.get("carbs") or 0, "fat": f.get("fat") or 0, "sugar": f.get("sugar") or 0, "salt": f.get("salt") or 0,
                    "typical_g": 100, "purchased": 0, "source_note": note[:480], "notes": (f.get("nota") or "")[:300]}
            data = {k: v for k, v in data.items() if k in cols}
            db.execute(f"INSERT INTO foods({', '.join(data)}) VALUES({', '.join('?' for _ in data)})", tuple(data.values()))
        have = {row[0].strip().lower() for row in db.execute("SELECT name FROM templates")}
        added = photos = 0
        for item in chosen:
            r, rev = item["recipe"], item["review"]
            if item["name"].strip().lower() in have:
                continue
            payload = {"items": [{"food": it["food_name"], "grams": it["grams"]} for it in r["items"]],
                       "category": item["category"], "recipe": True, "guide": _guide(r),
                       "source": dict(SOURCE, page=r.get("page"),
                                      book_kcal=rev.get("kcal_book"), calc_kcal=rev.get("kcal_calc"),
                                      status=rev.get("estado"), note=rev.get("motivo", ""))}
            cur = db.execute("INSERT INTO templates(name, notes, kind, payload) VALUES(?, ?, 'meal', ?)",
                             (item["name"], r.get("nota_conversion", "")[:500], json.dumps(payload, ensure_ascii=False)))
            added += 1
            photo = folder / "fotos" / f"{item['n']:02d}.jpg"
            if photo.is_file():
                dpp_photos.write_photo("templates", int(cur.lastrowid), dpp_photos.to_clean_jpeg(photo.read_bytes()))
                photos += 1
    print(f"Importadas {added} recetas y {photos} fotos. Alimentos nuevos revisados: {len(foods)}.")


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    if len(args) != 1:
        sys.exit(__doc__)
    run(Path(args[0]), "--apply" in sys.argv)
