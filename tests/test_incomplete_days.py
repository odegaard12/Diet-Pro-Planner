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

    def test_streak_and_logging_do_not_depend_on_the_range(self) -> None:
        with dpp_db.connect() as db:
            for n in range(3, 50):
                db.execute("INSERT INTO meals(date,time,name) VALUES(?,'14:00','Plato')", (ago(n),))
        for days in (7, 30, 90):
            s = self.client.get(f"/api/analytics/overview?days={days}", headers=_env.AUTH).get_json()
            self.assertEqual(s["summary"]["streak_days"], 50, days)
            self.assertEqual(sum(w["logged_days"] for w in s["weekly"]), 2)
        # 49 days since the first meal ever, two of them complete: the 41 before it were not missed.
        self.assertEqual(s["summary"]["logging_pct"], round(2 / 49 * 100))

    def test_the_first_week_is_whole(self) -> None:
        start = TODAY - timedelta(days=29)
        monday = start - timedelta(days=start.weekday())
        with dpp_db.connect() as db:
            row = db.execute("INSERT INTO workouts(date,time,name,minutes,kcal) VALUES(?,'10:00','Bici',40,300)", (monday.isoformat(),)).lastrowid
        try:
            first = self.client.get("/api/analytics/overview?days=30", headers=_env.AUTH).get_json()["weekly"][0]
            self.assertEqual((first["week"], first["workout_min"]), (monday.isoformat(), 40))
        finally:
            with dpp_db.connect() as db:
                db.execute("DELETE FROM workouts WHERE id=?", (row,))

    def test_figures_are_written_like_in_the_browser(self) -> None:
        from dpp_body_trends import _es
        self.assertEqual([_es(x) for x in (-1.25, 74.75, 0, None, 1.24)], ["−1,3", "74,8", "0,0", "0,0", "1,2"])

    def test_bad_input_and_no_session(self) -> None:
        for days in (None, [], {}, {"ayer": True}):
            self.assertEqual(self.mark(days).status_code, 400, days)
        self.assertEqual(self.client.post("/api/incomplete-days", json={"days": {ago(1): True}}).status_code, 401)


if __name__ == "__main__":
    unittest.main()
