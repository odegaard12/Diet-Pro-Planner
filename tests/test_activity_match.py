from __future__ import annotations

import unittest

import _env  # noqa: F401
import dpp_activity_plan_v020 as plans

DAY = "2026-12-20"


def plan(i, hour, sport, **more):
    return {"id": i, "date": DAY, "time": hour, "title": sport, "sport_type": sport, "minutes": 60, **more}


def done(i, hour, name):
    return {"id": i, "date": DAY, "time": hour, "name": name, "minutes": 58}


class ActivityMatchTests(unittest.TestCase):
    def status(self, planned, workouts):
        out, extra = plans._match_plans(planned, workouts, "2026-12-26")
        return [p["status"] for p in out], [w["id"] for w in extra]

    def test_a_plan_does_not_take_the_workout_of_another(self):
        planned = [plan(1, "10:00", "Pádel"), plan(2, "18:00", "Carrera")]
        self.assertEqual(self.status(planned, [done(9, "18:05", "Carrera por la tarde")]), (["missed", "completed"], []))
        self.assertEqual(self.status(planned, [done(8, "10:10", "Pádel"), done(9, "18:05", "Carrera")]), (["completed", "completed"], []))

    def test_another_sport_at_the_same_time_is_a_change(self):
        self.assertEqual(self.status([plan(1, "10:00", "Pádel")], [done(9, "10:05", "Paseo")]), (["changed"], []))

    def test_a_skipped_plan_takes_nothing(self):
        self.assertEqual(self.status([plan(1, "10:00", "Pádel", manual_status="skipped")], [done(9, "10:05", "Pádel")]), (["skipped"], [9]))


if __name__ == "__main__":
    unittest.main()
