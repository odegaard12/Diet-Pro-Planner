from __future__ import annotations

import unittest
from datetime import date, timedelta

import _env
import dpp_db
import dpp_entrypoint
import dpp_week_menu as wm

TODAY = date(2027, 1, 10)
EMPTY = {"days": {}, "done": {}, "extra": []}


class WeekMenuTests(unittest.TestCase):
    def setUp(self) -> None:
        with dpp_db.connect() as db:
            db.execute("DELETE FROM app_settings WHERE key='week_menu'")
            self.recipe = int(db.execute("SELECT MIN(id) m FROM templates").fetchone()["m"])
        self.client = dpp_entrypoint.app.test_client()

    def post(self, body):
        return self.client.post("/api/week-menu", json=body, headers=_env.AUTH)

    def saved(self):
        return self.client.get("/api/state", headers=_env.AUTH).get_json()["week_menu"]

    def test_two_phones_do_not_undo_each_other(self) -> None:
        day = date.today().isoformat()
        self.assertEqual(self.saved(), EMPTY)
        self.assertEqual(self.post({"days": {day: {"lunch": {"t": self.recipe, "x": 1.25}}}}).status_code, 200)
        self.assertEqual(self.post({"days": {day: {"dinner": {"t": str(self.recipe)}}}, "done": {"Tomate": True}, "client_id": "x"}).status_code, 200)
        self.post({"extra": {"Papel de cocina": True, "Hielo": True}})
        self.post({"extra": {"Hielo": False}})
        self.assertEqual(self.saved(), {"days": {day: {"lunch": {"t": self.recipe, "x": 1.25}, "dinner": {"t": self.recipe, "x": 1}}},
                                        "done": {"Tomate": day}, "extra": ["Papel de cocina"]})
        self.post({"days": {day: {"lunch": None, "dinner": None}}, "done": {"Tomate": False}})
        self.assertEqual(self.saved(), {"days": {}, "done": {}, "extra": ["Papel de cocina"]})
        self.assertIn("week_menu", self.client.get("/api/export", headers=_env.AUTH).get_json())

    def test_bad_changes_are_refused_and_change_nothing(self) -> None:
        day, far = date.today().isoformat(), (date.today() + timedelta(days=wm.AHEAD_DAYS + 1)).isoformat()
        ok = {"t": self.recipe}
        for body in ({"days": {"": {"lunch": ok}}}, {"days": {"2027-02-30": {"lunch": ok}}}, {"days": {far: {"lunch": ok}}}, {"days": {day: {"brunch": ok}}},
                     {"days": {day: {"lunch": {"t": 10 ** 9}}}}, {"days": {day: {"lunch": {"t": True}}}}, {"days": {day: {"lunch": {**ok, "x": 0}}}}, {"days": {day: {"lunch": {**ok, "x": "nan"}}}},
                     {"days": {day: {"lunch": 5}}}, {"days": {day: []}}, {"days": 5}, {"done": ["Tomate"]}, {"extra": "x"}, {"extra": {str(i): True for i in range(wm.MAX_NAMES + 1)}}):
            with self.subTest(body=str(body)[:60]):
                self.assertEqual(self.post(body).status_code, 400)
        self.assertEqual(self.saved(), EMPTY)
        self.assertEqual(self.client.post("/api/week-menu", json={}).status_code, 401)

    def test_old_days_and_old_ticks_are_dropped(self) -> None:
        menu = {"days": {"2026-12-01": {"lunch": {"t": 1, "x": 1}}, "2027-01-09": {"lunch": {"t": 1, "x": 1}}}, "done": {"Arroz": "2027-01-01", "Pan": "2027-01-08"}, "extra": []}
        self.assertEqual(wm.merge(menu, {}, {1}, TODAY), {"days": {"2027-01-09": {"lunch": {"t": 1, "x": 1}}}, "done": {"Pan": "2027-01-08"}, "extra": []})

    def test_a_damaged_value_reads_as_empty(self) -> None:
        with dpp_db.connect() as db:
            db.execute("INSERT INTO app_settings(key,value) VALUES('week_menu','{broken')")
        self.assertEqual(self.saved(), EMPTY)


if __name__ == "__main__":
    unittest.main()
