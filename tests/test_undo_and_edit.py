from __future__ import annotations

import unittest
from unittest import mock

import _env
import dpp_db
import dpp_entrypoint
import dpp_photos
import dpp_strava_legacy as strava
import dpp_undo

DAY = "2027-01-04"


class UndoAndEditTests(unittest.TestCase):
    def setUp(self) -> None:
        self.client = dpp_entrypoint.app.test_client()
        with dpp_db.connect() as db:
            for table in ("meals", "workouts", "weights"):
                db.execute(f"DELETE FROM {table} WHERE date=?", (DAY,))
            db.execute("DELETE FROM foods WHERE name LIKE 'Prueba %'")
        for name in ("Prueba uno", "Prueba dos"):
            self.call("post", "/api/foods", {"name": name, "kcal": 200, "protein": 10, "carbs": 5, "fat": 2, "typical_g": 50})

    def call(self, method, path, body=None, status=200):
        r = getattr(self.client, method)(path, json=body, headers=_env.AUTH)
        self.assertEqual(r.status_code, status, r.get_data(as_text=True))
        return r.get_json()

    def logged(self, kind="meals"):
        return [x for x in self.call("get", "/api/state")[kind] if x["date"] == DAY]

    def meal(self):
        items = [{"food_name": "Prueba uno", "grams": 100}, {"food_name": "Prueba dos", "grams": 50}]
        return self.call("post", "/api/meals", {"date": DAY, "time": "14:00", "name": "Comida", "notes": "x", "items": items})["id"]

    def drop_food(self, name):
        with dpp_db.connect() as db:
            db.execute("DELETE FROM foods WHERE name=?", (name,))

    def test_a_deleted_meal_comes_back_as_it_was(self) -> None:
        def plain(m):
            return {**{k: v for k, v in m.items() if k not in ("id", "items")}, "items": [{k: v for k, v in i.items() if k not in ("id", "meal_id", "food_id")} for i in m["items"]]}
        meal_id = self.meal()
        before = plain(self.logged()[0])
        token = self.call("delete", f"/api/meals/{meal_id}")["undo"]
        self.assertEqual(self.logged(), [])
        self.drop_food("Prueba dos")  # even if the food left the catalogue in between
        self.call("post", "/api/undo", {"token": token})
        self.assertEqual(plain(self.logged()[0]), before)
        self.call("post", "/api/undo", {"token": token}, 410)
        self.assertEqual(len(self.logged()), 1)

    def test_weights_and_strava_workouts_come_back(self) -> None:
        self.call("post", "/api/weights", {"date": DAY, "time": "08:00", "kg": 70})
        self.call("post", "/api/undo", {"token": self.call("delete", f"/api/weights/{self.logged('weights')[0]['id']}")["undo"]})
        self.assertEqual([w["kg"] for w in self.logged("weights")], [70])
        self.call("post", "/api/workouts", {"date": DAY, "time": "19:00", "name": "Carrera", "minutes": 30, "kcal": 300})
        with dpp_db.connect() as db:
            db.execute("UPDATE workouts SET source='strava', external_id='987' WHERE date=?", (DAY,))
        token = self.call("delete", f"/api/workouts/{self.logged('workouts')[0]['id']}")["undo"]
        self.assertIn("987", strava.read_ignored_ids())
        self.call("post", "/api/undo", {"token": token})
        self.assertNotIn("987", strava.read_ignored_ids())
        self.assertEqual(self.logged("workouts")[0]["external_id"], "987")

    def test_own_recipes_change_and_come_back_and_the_catalogue_is_safe(self) -> None:
        def mine():
            return next((t for t in self.call("get", "/api/state")["templates"] if t["name"].startswith("Prueba receta")), None)
        with dpp_db.connect() as db:
            db.execute("DELETE FROM templates WHERE name LIKE 'Prueba receta%'")
            db.execute("INSERT INTO templates(name,notes,kind,payload) VALUES('Catalogo de prueba','','meal','{\"recipe\": true, \"items\": []}') ON CONFLICT(name) DO NOTHING")
            fixed = db.execute("SELECT id FROM templates WHERE name='Catalogo de prueba'").fetchone()[0]
        items = [{"food": "Prueba uno", "grams": 100}]
        self.call("post", "/api/templates", {"name": "Prueba receta", "kind": "meal", "payload": {"items": items}})
        path = f"/api/templates/{mine()['id']}"
        self.call("put", path, {"name": "Prueba receta dos", "items": [{"food_name": "Prueba uno", "grams": 70}]})
        self.assertEqual(mine()["name"], "Prueba receta dos")
        self.assertIn("70", mine()["payload"])
        self.call("put", path, {"name": "Catalogo de prueba"}, 409)
        self.call("post", "/api/templates", {"name": "Catalogo de prueba", "payload": {"items": items}}, 409)
        self.call("delete", f"/api/templates/{fixed}", None, 409)
        dpp_photos.write_photo("templates", mine()["id"], b"jpeg")
        token = self.call("delete", path)["undo"]
        self.assertIsNone(mine())
        self.call("post", "/api/undo", {"token": token})
        self.assertEqual(dpp_photos.read_photo("templates", mine()["id"]), b"jpeg")
        self.call("delete", f"/api/templates/{mine()['id']}")
        with dpp_db.connect() as db:
            db.execute("DELETE FROM templates WHERE id=?", (fixed,))

    def test_a_workout_is_corrected(self) -> None:
        def one():
            return self.logged("workouts")[0]
        self.call("post", "/api/exercises", {"name": "Prueba MET", "met": 6})
        self.call("post", "/api/workouts", {"date": DAY, "time": "19:00", "name": "Prueba MET", "minutes": 30, "notes": "x"})
        path, estimate = f"/api/workouts/{one()['id']}", one()["kcal"]
        self.assertGreater(estimate, 0)
        self.call("put", path, {"minutes": 60, "kcal": estimate})  # an estimate follows the minutes
        self.assertAlmostEqual(one()["kcal"], estimate * 2, delta=1)
        self.assertEqual((one()["time"], one()["notes"]), ("19:00", "x"))
        self.call("put", path, {"kcal": 500})
        self.call("put", path, {"minutes": 45, "kcal": 500})  # the figure of a watch does not
        self.assertEqual((one()["minutes"], one()["kcal"]), (45, 500))
        self.call("post", "/api/workouts", {"date": DAY, "time": "20:00", "name": "Prueba MET", "minutes": 45, "notes": "x"})
        self.call("put", path, {"time": "20:00"}, 409)
        self.call("put", "/api/workouts/999999", {"minutes": 1}, 404)
        with dpp_db.connect() as db:
            db.execute("UPDATE workouts SET source='strava' WHERE date=?", (DAY,))
        self.call("put", path, {"minutes": 1}, 409)

    def test_a_deleted_food_comes_back_with_its_photo_and_its_meals(self) -> None:
        def food():
            return next((f for f in self.call("get", "/api/state")["foods"] if f["name"] == "Prueba uno"), None)
        self.meal()
        before = food()
        dpp_photos.write_photo("foods", before["id"], b"jpeg")
        token = self.call("delete", f"/api/foods/{before['id']}")["undo"]
        self.assertIsNone(food())
        self.assertIsNone(dpp_photos.read_photo("foods", before["id"]))
        self.assertEqual([i["food_id"] for i in self.logged()[0]["items"]][0], None)
        self.call("post", "/api/undo", {"token": token})
        after = food()
        self.addCleanup(dpp_photos.delete_photo, "foods", after["id"])
        self.assertEqual((after["kcal"], after["typical_g"]), (before["kcal"], before["typical_g"]))
        self.assertEqual(dpp_photos.read_photo("foods", after["id"]), b"jpeg")
        self.assertEqual(self.logged()[0]["items"][0]["food_id"], after["id"])
        self.call("delete", "/api/foods/99999999", status=404)

    def test_a_planned_activity_comes_back(self) -> None:
        def planned():
            return [x["title"] for x in self.call("get", f"/api/activity-plan?from={DAY}&to={DAY}")["plans"]]
        self.call("post", "/api/activity-plan", {"date": DAY, "time": "19:00", "sport_type": "Pádel", "title": "Prueba", "minutes": 60})
        with dpp_db.connect() as db:
            item_id = db.execute("SELECT max(id) FROM activity_plans").fetchone()[0]
        self.assertEqual(planned(), ["Prueba"])
        token = self.call("delete", f"/api/activity-plan/{item_id}")["undo"]
        self.assertEqual(planned(), [])
        self.call("post", "/api/undo", {"token": token})
        self.assertEqual(planned(), ["Prueba"])
        with dpp_db.connect() as db:
            db.execute("DELETE FROM activity_plans WHERE date=?", (DAY,))

    def test_what_cannot_be_undone_says_so(self) -> None:
        self.assertIsNone(self.call("delete", "/api/meals/99999999")["undo"])
        for body in ({}, {"token": "nope"}):
            self.call("post", "/api/undo", body, 410)
        self.assertEqual(self.client.post("/api/undo", json={}).status_code, 401)
        token = self.call("delete", f"/api/meals/{self.meal()}")["undo"]
        with mock.patch.object(dpp_undo, "KEEP_SECONDS", -1):
            self.call("post", "/api/undo", {"token": token}, 410)
        for _ in range(dpp_undo.KEEP_MAX + 5):
            self.call("delete", f"/api/meals/{self.meal()}")
        self.assertLessEqual(len(dpp_undo._bin), dpp_undo.KEEP_MAX)

    def test_a_meal_can_be_corrected_after_its_food_left_the_catalogue(self) -> None:
        meal_id = self.meal()
        self.drop_food("Prueba dos")
        self.call("put", f"/api/meals/{meal_id}", {"date": DAY, "time": "15:00", "name": "Cena", "items": [{"food_name": "Prueba uno", "grams": 50}, {"food_name": "Prueba dos", "grams": 100}]})
        meal = self.logged()[0]
        self.assertEqual((meal["time"], meal["name"], meal["totals"]["kcal"]), ("15:00", "Cena", 300))
        self.call("put", f"/api/meals/{meal_id}", {"date": DAY, "time": "15:00", "name": "Cena", "items": [{"food_name": "Prueba tres", "grams": 50}]}, 400)
        self.assertEqual(len(self.logged()[0]["items"]), 2)


    def test_a_dish_logged_only_by_its_calories(self) -> None:
        guess = {"food_name": "Tapas", "estimate": True, "kcal": 700, "protein": 30}
        head = {"date": DAY, "time": "21:00", "name": "Cena"}
        meal_id = self.call("post", "/api/meals", {**head, "items": [guess, {"food_name": "Prueba uno", "grams": 100}]})["id"]
        item = self.logged()[0]["items"][0]
        self.assertEqual((item["food_name"], item["food_id"], item["kcal"], item["protein"]), ("Tapas (a ojo)", None, 700, 30))
        self.assertAlmostEqual(item["protein"] * 4 + item["carbs"] * 4 + item["fat"] * 9, 700, delta=2)
        # corrected, with its mark already in the name; the protein never adds up to more than the calories
        self.call("put", f"/api/meals/{meal_id}", {**head, "items": [{**guess, "food_name": item["food_name"], "kcal": 100, "protein": 90}]})
        item = self.logged()[0]["items"][0]
        self.assertEqual((item["food_name"], item["kcal"], item["protein"], item["carbs"]), ("Tapas (a ojo)", 100, 25, 0))
        for bad in ({"kcal": 0}, {"kcal": 90000}, {"kcal": "x"}, {"kcal": None}, {"protein": -5}):
            self.call("post", "/api/meals", {**head, "items": [{**guess, **bad}]}, 400)


    def test_waist_is_optional_kept_and_checked(self) -> None:
        first = self.call("post", "/api/weights", {"date": DAY, "time": "07:30", "kg": 80, "waist": "92,5"})["id"]
        self.call("post", "/api/weights", {"date": DAY, "time": "08:30", "kg": 81, "waist": ""})
        waists = lambda: [w["waist"] for w in sorted(self.call("get", "/api/state")["weights"], key=lambda w: w["time"]) if w["date"] == DAY]
        self.assertEqual(waists(), [92.5, None])
        self.call("put", f"/api/weights/{first}", {"kg": 80.2})  # left out: it stays
        self.assertEqual(waists(), [92.5, None])
        self.call("put", f"/api/weights/{first}", {"waist": None})
        self.assertEqual(waists(), [None, None])
        for bad in (5, 900, "x"):
            self.call("put", f"/api/weights/{first}", {"waist": bad}, 400)


if __name__ == "__main__":
    unittest.main()
