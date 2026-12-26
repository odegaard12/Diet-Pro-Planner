from __future__ import annotations

import unittest
from datetime import date, timedelta

import _env
import dpp_db
import dpp_entrypoint

TODAY = date.today()


def ago(n: int) -> str:
    return (TODAY - timedelta(days=n)).isoformat()


class IncompleteDaysTests(unittest.TestCase):
    def setUp(self) -> None:
        self.client = dpp_entrypoint.app.test_client()
        with dpp_db.connect() as db:
            db.execute("DELETE FROM app_settings WHERE key='incomplete_days'")
            db.execute("DELETE FROM meal_items")
            db.execute("DELETE FROM meals")
            for n, kcal in ((0, 500), (1, 1000), (2, 600)):
                for time in ("09:00", "14:00"):
                    meal = db.execute("INSERT INTO meals(date,time,name) VALUES(?,?,'Plato')", (ago(n), time)).lastrowid
                    db.execute("INSERT INTO meal_items(meal_id,food_name,grams,kcal,protein,carbs,fat,sugar,salt) VALUES(?,'Arroz',100,?,10,10,10,0,0)", (meal, kcal))

    def mark(self, days):
        return self.client.post("/api/incomplete-days", json={"days": days}, headers=_env.AUTH)

    def summary(self):
        return self.client.get("/api/analytics/overview?days=7", headers=_env.AUTH).get_json()["summary"]

    def test_today_is_not_complete_yet(self) -> None:
        self.assertEqual((self.summary()["complete_days"], self.summary()["avg_kcal"]), (2, 1600))

    def test_a_marked_day_leaves_the_averages_and_comes_back(self) -> None:
        self.assertEqual(self.mark({ago(2): True}).get_json()["incomplete_days"], [ago(2)])
        self.assertEqual((self.summary()["complete_days"], self.summary()["avg_kcal"]), (1, 2000))
        self.assertEqual(self.client.get("/api/state", headers=_env.AUTH).get_json()["incomplete_days"], [ago(2)])
        self.mark({ago(1): True})  # another device: the first mark stays
        self.assertEqual(self.mark({ago(1): False}).get_json()["incomplete_days"], [ago(2)])
        self.mark({ago(2): False})
        self.assertEqual(self.summary()["complete_days"], 2)

    def test_bad_input_and_no_session(self) -> None:
        for days in (None, [], {}, {"ayer": True}):
            self.assertEqual(self.mark(days).status_code, 400, days)
        self.assertEqual(self.client.post("/api/incomplete-days", json={"days": {ago(1): True}}).status_code, 401)


if __name__ == "__main__":
    unittest.main()
