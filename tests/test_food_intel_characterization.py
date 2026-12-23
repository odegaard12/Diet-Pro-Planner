"""Characterization tests for /api/food-intel/day and /api/body-snapshot/latest
with the rules in dpp_food_intel_rules.py.

They pin the behaviour of the whole endpoint, on top of the unit tests of the rules.
"""

from __future__ import annotations

import unittest

import _env
import dpp_db
import dpp_entrypoint
import dpp_profile
from test_api_core import reset_user_data

DAY = "2026-06-01"
PROTEIN_ADVICE = "Cierra con 20-30 g de proteína: merluza, huevo, jamón, atún o yogur proteico."
# Makes the day analysable (>= 2 meals and >= 600 kcal).
FILLER = ("20:00", "Cena", "", [("Arroz", 200, 700, 6)])


class FoodIntelDayTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.app = dpp_entrypoint.app
        cls.app.config.update(TESTING=True)

    def setUp(self) -> None:
        reset_user_data()
        self.client = self.app.test_client()

    def day(self, meals, filler=True):
        meals = list(meals) + ([FILLER] if filler else [])
        with dpp_db.connect() as db:
            for time, name, notes, items in meals:
                mid = db.execute("INSERT INTO meals(date,time,name,notes) VALUES(?,?,?,?)", (DAY, time, name, notes)).lastrowid
                for fname, grams, kcal, prot in items:
                    db.execute(
                        "INSERT INTO meal_items(meal_id,food_name,grams,kcal,protein,carbs,fat,sugar,salt) VALUES(?,?,?,?,?,?,?,?,?)",
                        (mid, fname, grams, kcal, prot, 0, 0, 0, 0),
                    )
        resp = self.client.get(f"/api/food-intel/day?date={DAY}", headers=_env.AUTH)
        self.assertEqual(resp.status_code, 200)
        return resp.get_json()

    @staticmethod
    def extras(d):
        return d["analysis"]["rules"]["extras"]

    @staticmethod
    def notes_of(d, meal_name):
        return [m["notes"] for m in d["meals"] if m["name"] == meal_name][0]

    # ---- oil rule -------------------------------------------------------
    def test_oil_counts_only_pure_oil_items(self) -> None:
        d = self.day([("12:00", "Comida", "", [("Aceite de oliva", 10, 90, 0), ("Pollo con aceite", 100, 100, 20)])])
        self.assertEqual(d["oil_g"], 10.0)
        self.assertEqual(d["analysis"]["oil_g"], 10.0)
        self.assertEqual(d["summary"]["oil_g"], 10.0)  # the legacy value would be 110
        self.assertEqual(d["meals"][0]["oil_g"], 10.0)
        # v0.8.2: the rule message now uses the same pure-oil total (10 g), so "Pollo con aceite" no longer says "Aceite alto".
        self.assertEqual(d["analysis"]["rules"]["oil"]["message"], "Aceite controlado")

    def test_oil_brand_prefix_counts_and_dish_with_oil_does_not(self) -> None:
        d = self.day([("12:00", "Comida", "", [("Aceite oliva Hacendado", 5, 45, 0), ("Patatas fritas en aceite", 200, 300, 4)])])
        self.assertEqual(d["oil_g"], 5.0)

    def test_oil_zero_when_no_oil_item(self) -> None:
        d = self.day([("12:00", "Comida", "", [("Pollo", 100, 100, 20)])])
        self.assertEqual(d["oil_g"], 0.0)
        self.assertEqual(d["analysis"]["oil_g"], 0.0)
        self.assertEqual(d["analysis"]["rules"]["oil"]["message"], "Aceite controlado")

    def test_insufficient_day_still_gets_oil_keys(self) -> None:
        d = self.day([("12:00", "Comida", "", [("Aceite", 10, 90, 0)])], filler=False)
        self.assertEqual(d["analysis"]["semaphore"], "insufficient")
        self.assertEqual(d["analysis"]["rules"], {})
        self.assertEqual(d["analysis"]["oil_g"], 10.0)
        self.assertEqual(d["oil_g"], 10.0)

    # ---- extras ---------------------------------------------------------
    def test_real_sweets_are_extras_and_look_alikes_are_not(self) -> None:
        d = self.day([("12:00", "Comida", "", [("Chocolate con leche", 20, 100, 1), ("Galleta maria", 30, 100, 2)])])
        self.assertEqual(self.extras(d)["message"], "Extras detectados: chocolate, galleta")
        self.assertIn("No añadas más extras hoy: chocolate, galleta.", d["analysis"]["recommendations"])

    def test_protein_drinks_and_notes_are_not_extras(self) -> None:
        d = self.day([("12:00", "Comida", "hoy sin chocolate", [("Batido proteico chocolate", 250, 170, 25)])])
        self.assertEqual((self.extras(d)["hits"], self.extras(d)["message"]), ([], "Sin extras relevantes"))

    # ---- protein advice -------------------------------------------------
    def test_protein_advice_follows_the_profile_target(self) -> None:
        low = dpp_profile.legacy_targets()["protein_target_min_g"]
        d = self.day([("12:00", "Comida", "", [("Pollo", 500, 500, low - 20)])])  # the filler dinner adds 6 g
        self.assertEqual(d["analysis"]["main_action"], PROTEIN_ADVICE)
        self.assertEqual(d["analysis"]["rules"]["protein"]["message"], "Falta proteína útil")

    def test_enough_protein_has_no_advice(self) -> None:
        low = dpp_profile.legacy_targets()["protein_target_min_g"]
        d = self.day([("12:00", "Comida", "", [("Pollo", 500, 500, low)])])
        self.assertNotIn(PROTEIN_ADVICE, d["analysis"]["recommendations"])
        self.assertEqual(d["analysis"]["rules"]["protein"]["message"], "Proteína en objetivo")

    def test_user_notes_are_never_rewritten(self) -> None:
        note = "Falta proteína útil (objetivo 130-150 g)"
        d = self.day([("12:00", "Comida", note, [("Pollo", 500, 500, 140)])])
        self.assertEqual(self.notes_of(d, "Comida"), note)

    def test_vegetables_are_recognised(self) -> None:
        d = self.day([("12:00", "Comida", "", [("Brócoli", 150, 50, 4), ("Tomates cherry", 100, 20, 1)])])
        self.assertEqual(d["analysis"]["rules"]["fruit_veg_fiber"]["message"], "Fruta/verdura suficiente")

    def test_other_food_intel_routes_are_untouched(self) -> None:
        resp = self.client.get("/api/food-intel/health", headers=_env.AUTH)
        self.assertEqual(resp.status_code, 200)
        self.assertNotIn("oil_g", resp.get_json())


class BodySnapshotTests(unittest.TestCase):
    ALIASES = ("biocharge_current", "biocharge_wakeup", "biocharge", "hybrid_charge", "hybird_charge")

    @classmethod
    def setUpClass(cls) -> None:
        cls.app = dpp_entrypoint.app
        cls.app.config.update(TESTING=True)

    def setUp(self) -> None:
        self.client = self.app.test_client()
        self.drop()

    def tearDown(self) -> None:
        self.drop()

    @staticmethod
    def drop() -> None:
        with dpp_db.connect() as db:
            db.execute("DROP TABLE IF EXISTS body_composition")

    @staticmethod
    def seed(rows) -> None:
        with dpp_db.connect() as db:
            db.execute(
                "CREATE TABLE body_composition(id INTEGER PRIMARY KEY, date TEXT, time TEXT, metric TEXT,"
                " value REAL, unit TEXT, source TEXT, confidence TEXT, notes TEXT)"
            )
            for date, time, metric, value in rows:
                db.execute(
                    "INSERT INTO body_composition(date,time,metric,value,unit,source,confidence,notes) VALUES(?,?,?,?,?,?,?,?)",
                    (date, time, metric, value, "u", "scale", None, None),
                )

    def get(self):
        resp = self.client.get("/api/body-snapshot/latest", headers=_env.AUTH)
        self.assertEqual(resp.status_code, 200)
        return resp.get_json()

    def test_missing_table_is_unavailable(self) -> None:
        self.assertEqual(
            self.get(),
            {"ok": True, "available": False, "version": "v0.0.14.1", "reason": "body_composition table not found"},
        )

    def test_empty_table_is_unavailable(self) -> None:
        self.seed([])
        self.assertEqual(self.get()["reason"], "no body composition records")

    def test_single_alias_is_copied_to_all_aliases(self) -> None:
        self.seed([("2026-06-01", "07:00", "hybrid_charge", 80.0), ("2026-06-01", "07:00", "weight", 80.0)])
        m = self.get()["metrics"]
        for alias in self.ALIASES:
            self.assertEqual(m[alias]["value"], 80.0, alias)
            self.assertEqual(m[alias]["source"], "scale")
            self.assertEqual(m[alias]["confidence"], "media")  # null confidence -> default
        self.assertEqual(sorted(m), sorted(set(self.ALIASES) | {"weight"}))

    def test_alias_priority_and_existing_values_win(self) -> None:
        self.seed([("2026-06-01", "07:00", "biocharge", 60.0), ("2026-06-01", "07:00", "hybrid_charge", 90.0)])
        m = self.get()["metrics"]
        # biocharge precedes hybrid_charge in the search order, so it is the copy source
        self.assertEqual(m["biocharge_current"]["value"], 60.0)
        self.assertEqual(m["biocharge_wakeup"]["value"], 60.0)
        self.assertEqual(m["hybrid_charge"]["value"], 90.0)  # setdefault: an existing key is not overwritten
        self.assertEqual(m["hybird_charge"]["value"], 60.0)

    def test_no_charge_metric_leaves_metrics_untouched(self) -> None:
        self.seed([("2026-06-01", "07:00", "weight", 80.0)])
        d = self.get()
        self.assertEqual(list(d["metrics"]), ["weight"])
        self.assertEqual(d["derived"], {"fat_mass_kg": None, "lean_mass_kg": None, "muscle_weight_pct": None})

    def test_latest_snapshot_deltas_and_previous(self) -> None:
        self.seed([
            ("2026-05-30", "07:00", "weight", 81.0),
            ("2026-05-30", "07:00", "biocharge_wakeup", 50.0),
            ("2026-06-01", "07:00", "weight", 80.0),
            ("2026-06-01", "07:00", "body_fat_pct", 20.0),
            ("2026-06-01", "07:00", "biocharge_wakeup", 70.0),
        ])
        d = self.get()
        self.assertEqual(d["date"], "2026-06-01")
        self.assertEqual(d["previous"], {"date": "2026-05-30", "time": "07:00"})
        self.assertEqual(d["deltas"], {"weight": -1.0, "biocharge_wakeup": 20.0})  # body_fat_pct has no previous value
        self.assertEqual(d["derived"]["fat_mass_kg"], 16.0)
        self.assertEqual(d["derived"]["lean_mass_kg"], 64.0)
        self.assertIn(d["freshness"]["label"], ("recent", "old"))  # depends on today's date vs the fixed 2026-06-01
        # current behaviour: alias copies are added by the hook after deltas were computed
        self.assertNotIn("biocharge_current", d["deltas"])
        self.assertEqual(d["metrics"]["biocharge_current"]["value"], 70.0)


if __name__ == "__main__":
    unittest.main()
