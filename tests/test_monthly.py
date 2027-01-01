from __future__ import annotations

import unittest
from datetime import date

import _env
import dpp_analytics
import dpp_db
import dpp_entrypoint  # noqa: F401  (creates the tables)


class MonthlyTests(unittest.TestCase):
    def setUp(self) -> None:
        with dpp_db.connect() as db:
            for table in ("meal_items", "meals", "workouts", "weights"):
                db.execute(f"DELETE FROM {table}")
            for day in ("2020-11-30", "2020-12-01", "2020-12-31"):
                for time in ("09:00", "14:00"):
                    meal = db.execute("INSERT INTO meals(date,time,name) VALUES(?,?,'Plato')", (day, time)).lastrowid
                    db.execute("INSERT INTO meal_items(meal_id,food_name,grams,kcal,protein,carbs,fat,sugar,salt) VALUES(?,'Arroz',100,900,40,10,10,0,0)", (meal,))
            db.execute("INSERT INTO workouts(date,time,name,minutes,kcal) VALUES('2020-12-05','10:00','Bici',40,300)")
            for day, kg in (("2020-12-02", 80), ("2020-12-30", 78), ("2019-01-31", 90)):
                db.execute("INSERT INTO weights(date,time,kg,official) VALUES(?,'07:30',?,1)", (day, kg))

    def tearDown(self) -> None:
        with dpp_db.connect() as db:
            for table in ("meal_items", "meals", "workouts", "weights"):
                db.execute(f"DELETE FROM {table}")

    def test_months_are_whole_and_empty_ones_are_left_out(self) -> None:
        rows = dpp_analytics._monthly(date(2021, 1, 1))
        self.assertEqual([r["month"] for r in rows], ["2020-11", "2020-12"])  # January 2019 is out of the 24 months
        self.assertEqual(rows[1], {"month": "2020-12", "meals": 4, "logged_days": 2, "complete_days": 2, "avg_kcal": 1800, "avg_protein": 80.0,
                                   "workouts": 1, "workout_min": 40, "avg_weight": 79.0, "first_weight": 80.0, "last_weight": 78.0})

    def test_december_looks_back_to_january_of_the_year_before(self) -> None:
        self.assertEqual([r["month"] for r in dpp_analytics._monthly(date(2020, 12, 31))], ["2019-01", "2020-11", "2020-12"])

    def test_the_page_gets_them_whatever_the_range(self) -> None:
        self.assertIsInstance(dpp_entrypoint.app.test_client().get("/api/analytics/overview?days=7", headers=_env.AUTH).get_json()["monthly"], list)


if __name__ == "__main__":
    unittest.main()
