"""Pure-function tests for dpp_food_intel_rules (no Flask)."""

from __future__ import annotations

import unittest

import _env  # noqa: F401
from dpp_food_intel_rules import extras, is_oil, normalize_body_snapshot, produce_count


class RulesTests(unittest.TestCase):
    def test_oil_is_the_product_not_a_dish_with_oil(self) -> None:
        self.assertTrue(is_oil("Aceite oliva virgen extra") and is_oil("AOVE"))
        self.assertFalse(is_oil("Pollo al aceite") or is_oil("Aceitunas verdes"))

    def test_extras(self) -> None:
        self.assertEqual(extras(["Pepsi", "Chocolate con leche", "Bollería", "Turrón blando", "Nocilla"]), ["refresco", "chocolate", "bollería", "dulces"])
        for plain in ("Pepsi Zero", "Refresco sin azúcar", "Batido proteico chocolate", "Protein cacao", "Chocolate negro 85%", "Tortilla francesa",
                      "Tarta de queso con galleta", "Patata dulce", "Cola de merluza", "Repollo"):
            self.assertEqual(extras([plain]), [], plain)

    def test_produce(self) -> None:
        self.assertEqual(produce_count(["Tomate", "Tomates cherry", "Brócoli", "Judías verdes"]), 3)
        self.assertEqual(produce_count(["Yogur de fresa", "Mermelada de naranja", "Patata cocida", "Pollo", "Colacao", "Perejil"]), 0)

    def test_body_snapshot_aliases(self) -> None:
        out = normalize_body_snapshot({"metrics": {"hybrid_charge": {"value": 7}}})
        self.assertEqual(out["metrics"]["biocharge"], {"value": 7})
        self.assertEqual(len(out["metrics"]), 5)

    def test_body_snapshot_other_shapes_pass_through(self) -> None:
        for data in ({"available": False}, {"metrics": []}, {"metrics": {"weight": {"value": 1}}}):
            self.assertEqual(normalize_body_snapshot(dict(data)), data)


if __name__ == "__main__":
    unittest.main()
