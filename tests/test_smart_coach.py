"""The Coach only says what the records show."""

from __future__ import annotations

import unittest

import _env
import dpp_entrypoint
from test_api_core import reset_user_data

DAY, BEFORE = "2026-06-02", "2026-06-01"


class CoachTests(unittest.TestCase):
    def setUp(self) -> None:
        reset_user_data()
        self.client = dpp_entrypoint.app.test_client()

    def coach(self, today=(), yesterday=()):
        for day, meals in ((DAY, today), (BEFORE, yesterday)):
            for name, foods in meals:
                for food in foods:
                    self.client.post("/api/foods", json={"name": food, "kcal": 100, "protein": 5}, headers=_env.AUTH)
                body = {"date": day, "time": "09:00", "name": name, "items": [{"food_name": f, "grams": 100} for f in foods]}
                self.assertEqual(self.client.post("/api/meals", json=body, headers=_env.AUTH).status_code, 200)
        return self.client.get(f"/api/smart-coach/day?date={DAY}", headers=_env.AUTH).get_json()["coach"]

    def test_an_omelette_yesterday_is_not_a_sweet(self) -> None:
        coach = self.coach(yesterday=[("Cena tortilla", ["Tortilla francesa"])])
        self.assertIsNone(coach["messages"]["yesterday"])

    def test_sweets_yesterday_are_named(self) -> None:
        coach = self.coach(yesterday=[("Merienda", ["Galletas María"])])
        self.assertEqual(coach["messages"]["yesterday"], "Ayer hubo galleta: hoy come normal, sin compensar.")

    def test_breakfast_message_does_not_invent_foods(self) -> None:
        coach = self.coach(today=[("Desayuno", ["Tortilla francesa"])])
        self.assertNotIn("plátano", coach["next_meal"]["why"])
        self.assertIn("solo está el desayuno", coach["flags"])

    def test_only_dry_carbs_are_weighed_dry(self) -> None:
        import dpp_smart_coach as smart
        for name, dry in (("Arroz blanco (crudo)", True), ("Pasta seca", True), ("Garbanzos cocidos", False), ("Patata", False), ("Pan integral", False)):
            for active in (True, False):
                self.assertEqual("en seco" in smart.carb_portion(name, active), dry, name)

    def test_a_yoghurt_is_never_the_plate(self) -> None:
        import dpp_smart_coach as smart
        rice = {"name": "Arroz", "category": "carb", "available": True}
        yoghurt = {"name": "Yogur natural", "category": "dairy", "available": True}
        meal = smart._build_pantry_next_meal({"available": True, "items": [yoghurt, rice]}, "", False)
        self.assertIn("De postre, yogur natural", meal["primary"])
        self.assertTrue(meal["primary"].startswith("Huevos, pescado"))
        chicken = {"name": "Pechuga de pollo", "category": "protein", "available": True}
        meal = smart._build_pantry_next_meal({"available": True, "items": [yoghurt, chicken, rice]}, "", False)
        self.assertEqual(meal["primary"], "Pechuga de pollo 220-250 g, con verdura 250-300 g y arroz 40-50 g en seco.")


if __name__ == "__main__":
    unittest.main()
