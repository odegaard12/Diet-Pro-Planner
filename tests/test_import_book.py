"""The book importer: only reviewed recipes go in, sources are kept, photos are re-encoded, and re-running adds nothing."""

import io
import json
import tempfile
import unittest
from pathlib import Path

import _env  # noqa: F401  (isolated data dir + auth token; must come first)
from PIL import Image

import dpp_config
import dpp_db
import dpp_entrypoint  # noqa: F401  (migrates the isolated database)
import dpp_import_book as imp


def _jpeg() -> bytes:
    out = io.BytesIO()
    Image.new("RGB", (40, 30), "orange").save(out, "JPEG")
    return out.getvalue()


class ImportBookTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        dpp_db.migrate(backup=False)
        cls.folder = Path(tempfile.mkdtemp(prefix="dpp-book-"))
        (cls.folder / "fotos").mkdir()
        recipes = [
            {"name": "Receta buena", "category": "snack", "time_min": 15, "page": 14, "nota_conversion": "",
             "items": [{"food_name": "Huevo entero", "grams": 50}, {"food_name": "Kale de prueba", "grams": 80}],
             "steps": ["1. Bate.", "2. Cocina."]},
            {"name": "Receta dudosa", "category": "comida", "items": [{"food_name": "Huevo entero", "grams": 10}], "steps": ["1. Nada."]},
        ]
        final = [{"n": 1, "estado": "ok", "kcal_book": 100, "kcal_calc": 95, "motivo": ""},
                 {"n": 2, "estado": "dudosa", "kcal_book": 50, "kcal_calc": 90, "motivo": "no cuadra"}]
        foods = [{"name": "Kale de prueba", "kcal": 49, "protein": 4.3, "carbs": 9, "fat": 0.9, "sugar": 2.3, "salt": 0.1,
                  "fuente": "USDA FDC de prueba", "verificar": False, "nota": ""}]
        for name, data in (("recetas.json", recipes), ("recetas_final.json", final), ("alimentos_nuevos_final.json", foods)):
            (cls.folder / name).write_text(json.dumps(data), encoding="utf-8")
        (cls.folder / "fotos" / "01.jpg").write_bytes(_jpeg())
        (cls.folder / "fotos" / "02.jpg").write_bytes(_jpeg())

    def _payloads(self):
        with dpp_db.connect() as db:
            return {n: json.loads(p) for n, p in db.execute("SELECT name, payload FROM templates")}

    def test_dry_run_writes_nothing(self):
        imp.run(self.folder, apply=False)
        self.assertNotIn("Receta buena", self._payloads())

    def test_import_keeps_source_skips_doubtful_and_is_idempotent(self):
        imp.run(self.folder, apply=True)
        imp.run(self.folder, apply=True)
        payloads = self._payloads()
        self.assertIn("Receta buena", payloads)
        self.assertNotIn("Receta dudosa", payloads)
        p = payloads["Receta buena"]
        self.assertEqual(p["category"], "merienda")
        self.assertEqual(p["source"]["publisher"], "Ministerio de Consumo (España)")
        self.assertEqual(p["source"]["book_kcal"], 100)
        self.assertEqual(p["guide"]["pasos"], ["Bate.", "Cocina."])
        with dpp_db.connect() as db:
            self.assertEqual(db.execute("SELECT COUNT(*) FROM templates WHERE name='Receta buena'").fetchone()[0], 1)
            self.assertEqual(db.execute("SELECT COUNT(*) FROM foods WHERE name='Kale de prueba'").fetchone()[0], 1)
            tid = db.execute("SELECT id FROM templates WHERE name='Receta buena'").fetchone()[0]
        photo = dpp_config.DATA_DIR / "photos" / "templates" / f"{tid}.jpg"
        with Image.open(photo) as img:
            self.assertEqual(img.format, "JPEG")
            self.assertFalse(img.getexif())


if __name__ == "__main__":
    unittest.main()
