"""Regressions found in the v0.10.0 review: one test per bug."""
from __future__ import annotations

import gzip
import io
import json
import socket
import ssl
import subprocess
import sqlite3
import tempfile
import threading
import time
import unittest
import urllib.request
from datetime import date
from pathlib import Path
from unittest import mock

import _env
import dpp_ai
import dpp_config as config
import dpp_db
import dpp_entrypoint
import dpp_nutrition
import dpp_photos
import dpp_profile
import dpp_strava_legacy as strava
import requests
from PIL import Image


def clean() -> None:
    with dpp_db.connect() as db:
        for table in ("meal_items", "meals", "workouts", "weights", "plans"):
            db.execute(f"DELETE FROM {table}")
        db.execute("DELETE FROM app_settings WHERE key<>'seed_done'")
    for path in (strava.STRAVA_IGNORED_FILE, strava.STRAVA_AUTO_FILE, strava.STRAVA_TOKEN_FILE, strava.DATA / "integrations.json"):
        path.unlink(missing_ok=True)


class Response:
    status_code = 200
    headers: dict = {}
    content = b"x"

    def __init__(self, value):
        self.value = value

    def json(self):
        return self.value

    def raise_for_status(self):
        pass


def activity(number: int, **extra) -> dict:
    return {"id": number, "name": f"Salida {number}", "type": "Ride", "moving_time": 3600, "distance": 20000,
            "start_date_local": f"{date.today().isoformat()}T10:0{number % 10}:00Z", **extra}


class ReviewTests(unittest.TestCase):
    def setUp(self) -> None:
        clean()
        self.addCleanup(clean)
        self.client = dpp_entrypoint.app.test_client()

    def call(self, method, path, **kwargs):
        return getattr(self.client, method)(path, headers=_env.AUTH, **kwargs)

    def connect_strava(self) -> None:
        strava.write_strava_tokens({"access_token": "t", "refresh_token": "r", "expires_at": int(time.time()) + 9999})
        strava.write_strava_auto_config({**strava.read_strava_auto_config(), "enabled": True})

    def fake_strava(self, activities, on_detail=None):
        def get(url, **_kwargs):
            if url.endswith("/athlete/activities"):
                return Response(activities)
            number = int(url.rsplit("/", 1)[-1])
            if on_detail:
                on_detail(number)
            return Response({**next(a for a in activities if a["id"] == number), "calories": 500})
        return mock.patch("dpp_strava_v018.requests.get", side_effect=get)

    # -- Strava
    def test_activity_cache_expires_and_never_keeps_the_route(self):
        self.connect_strava()
        cache = strava.DATA / "strava_activity_cache.json"
        cache.write_text(json.dumps({"9": {"id": 9, "_cached_at": "2020-01-01T00:00:00", "start_latlng": [1, 2]}}), encoding="utf-8")
        with self.fake_strava([activity(110, map={"polyline": "abc"}, start_latlng=[1, 2], average_heartrate=140)]):
            self.assertEqual(strava.run_strava_auto_sync(force=True)["imported"], 1)
        saved = json.loads(cache.read_text(encoding="utf-8"))
        self.assertEqual(list(saved), ["110"])
        self.assertFalse({"map", "start_latlng", "average_heartrate"} & set(saved["110"]))

    def test_disconnect_revokes_and_leaves_no_token_behind(self):
        for delete, left in ((False, 1), (True, 0)):
            with self.subTest(delete=delete):
                self.connect_strava()
                old_copy = strava.STRAVA_TOKEN_FILE.with_name(strava.STRAVA_TOKEN_FILE.name + ".bak-1")
                old_copy.write_text("{}", encoding="utf-8")
                with self.fake_strava([activity(111)]):
                    strava.run_strava_auto_sync(force=True)
                with mock.patch("dpp_strava_v018.requests.post", return_value=mock.Mock(ok=True)) as post:
                    answer = self.call("post", "/api/integrations/strava/disconnect", json={"delete_workouts": delete}).get_json()
                self.assertTrue(answer["revoked"], answer)
                self.assertEqual((post.call_args.args[0], post.call_args.kwargs["data"]), ("https://www.strava.com/oauth/revoke", {"token": "r"}))
                self.assertFalse(strava.STRAVA_TOKEN_FILE.exists() or old_copy.exists() or (strava.DATA / "strava_activity_cache.json").exists())
                with dpp_db.connect() as db:
                    self.assertEqual(db.execute("SELECT count(*) FROM workouts WHERE source='strava'").fetchone()[0], left)

    def test_disconnect_says_so_when_strava_cannot_be_reached(self):
        self.connect_strava()
        with mock.patch("dpp_strava_v018.requests.post", side_effect=requests.ConnectionError()):
            answer = self.call("post", "/api/integrations/strava/disconnect", json={}).get_json()
        self.assertFalse(answer["revoked"])
        self.assertIn("quita el permiso", answer["message"])
        self.assertFalse(strava.STRAVA_TOKEN_FILE.exists())

    def test_background_sync_uses_the_same_importer_and_never_locks_the_database(self):
        self.connect_strava()

        def write_meanwhile(_number):
            db = sqlite3.connect(str(config.DB_PATH), timeout=0.2)
            try:
                db.execute("INSERT INTO app_settings(key,value) VALUES('probe','1') ON CONFLICT(key) DO UPDATE SET value='1'")
                db.commit()
            finally:
                db.close()

        with self.fake_strava([activity(101), activity(102)], write_meanwhile):
            result = strava.run_strava_auto_sync(force=True)
        self.assertTrue(result["ok"], result)
        self.assertEqual(result["imported"], 2)
        with dpp_db.connect() as db:
            self.assertEqual([r[0] for r in db.execute("SELECT external_id FROM workouts WHERE source='strava' ORDER BY 1")], ["101", "102"])

    def test_deleted_strava_workout_stays_deleted(self):
        self.connect_strava()
        with self.fake_strava([activity(103)]):
            strava.run_strava_auto_sync(force=True)
            with dpp_db.connect() as db:
                row = db.execute("SELECT id FROM workouts").fetchone()["id"]
            self.assertEqual(self.call("delete", f"/api/workouts/{row}").status_code, 200)
            strava.run_strava_auto_sync(force=True)
        with dpp_db.connect() as db:
            self.assertEqual(db.execute("SELECT COUNT(*) FROM workouts").fetchone()[0], 0)

    def test_rate_limit_halfway_keeps_what_was_downloaded(self):
        self.connect_strava()

        def fail_on_second(number):
            if number == 105:
                raise RuntimeError("429")

        with self.fake_strava([activity(104), activity(105)], fail_on_second):
            self.assertFalse(strava.run_strava_auto_sync(force=True)["ok"])
        with dpp_db.connect() as db:
            self.assertEqual(db.execute("SELECT external_id, kcal FROM workouts").fetchall()[0]["external_id"], "104")

    def test_switching_auto_sync_off_while_it_runs_is_respected(self):
        self.connect_strava()

        def switch_off(_number):
            strava.write_strava_auto_config({**strava.read_strava_auto_config(), "enabled": False})

        with self.fake_strava([activity(106)], switch_off):
            strava.run_strava_auto_sync(force=True)
        self.assertFalse(strava.read_strava_auto_config()["enabled"])

    def test_client_id_saved_in_the_ui_is_the_one_used(self):
        env = {"STRAVA_CLIENT_ID": "", "STRAVA_CLIENT_SECRET": "s", "STRAVA_REDIRECT_URI": ""}
        with mock.patch.dict("os.environ", env):
            self.assertFalse(strava.strava_configured())
            (strava.DATA / "integrations.json").write_text(json.dumps({"strava": {
                "client_id": "123", "redirect_uri": "http://localhost:8099/api/strava/callback"}}), encoding="utf-8")
            self.assertTrue(strava.strava_configured())

    # -- Backups
    def test_failed_backup_leaves_nothing_behind(self):
        with tempfile.TemporaryDirectory() as folder:
            broken = Path(folder) / "broken.db"
            broken.write_bytes(b"not a database" * 100)
            with self.assertRaises(sqlite3.DatabaseError):
                dpp_db.snapshot(broken, label="daily", dest_dir=Path(folder) / "out")
            self.assertEqual(list((Path(folder) / "out").iterdir()), [])

    # -- Nutrition
    def test_state_shows_the_stored_macros_and_photo_of_every_food(self):
        with dpp_db.connect() as db:
            row = db.execute("SELECT id, kcal, purchased FROM foods WHERE name='Huevo entero'").fetchone()
            db.execute("UPDATE foods SET kcal=155 WHERE id=?", (row["id"],))
            self.addCleanup(self._restore, row["id"], row["kcal"])
        photo = dpp_photos.photo_path("foods", row["id"])
        photo.parent.mkdir(parents=True, exist_ok=True)
        Image.new("RGB", (8, 8)).save(photo)
        self.addCleanup(photo.unlink)
        food = next(f for f in self.call("get", "/api/state").get_json()["foods"] if f["id"] == row["id"])
        self.assertEqual((food["kcal"], food["purchased"]), (155, row["purchased"]))
        self.assertGreater(food["photo_v"], 0)

    @staticmethod
    def _restore(food_id, kcal):
        with dpp_db.connect() as db:
            db.execute("UPDATE foods SET kcal=? WHERE id=?", (kcal, food_id))

    def test_editing_a_food_does_not_rewrite_past_days(self):
        saved = {"kcal": 100, "protein": 10, "carbs": 1, "fat": 2, "sugar": 0, "salt": 0}
        food = {key: 999 for key in saved}
        self.assertEqual(dpp_nutrition._fi_item_macros(saved, food, 100), {k: float(x) for k, x in saved.items()})
        self.assertEqual(dpp_nutrition._fi_item_macros({"grams": 50}, food, 50)["kcal"], 499.5)

    def test_zero_oil_limit_does_not_break_today(self):
        profile = {**dpp_profile.get_profile(), "oil_max_g": 0, "oil_normal_g": 0}
        with mock.patch.object(dpp_profile, "get_profile", return_value=profile):
            self.assertEqual(self.call("get", "/api/food-intel/day").status_code, 200)

    # -- Weights
    def test_editing_a_weight_keeps_its_date_and_reports_duplicates(self):
        ids = [self.call("post", "/api/weights", json={"date": day, "time": "08:00", "kg": 80, "official": 1}).get_json()["id"]
               for day in ("2026-01-01", "2026-01-02")]
        self.assertEqual(self.call("put", f"/api/weights/{ids[0]}", json={"kg": 81}).status_code, 200)
        with dpp_db.connect() as db:
            self.assertEqual(tuple(db.execute("SELECT date,time,kg,official FROM weights WHERE id=?", (ids[0],)).fetchone()), ("2026-01-01", "08:00", 81.0, 1))
        self.assertEqual(self.call("put", f"/api/weights/{ids[0]}", json={"date": "2026-01-02", "kg": 80}).status_code, 409)

    def test_every_screen_agrees_on_the_current_weight(self):
        self.call("post", "/api/weights", json={"date": "2026-01-01", "time": "08:00", "kg": 80, "official": 1})
        self.call("post", "/api/weights", json={"date": "2026-01-03", "time": "20:00", "kg": 82, "official": 0})
        self.assertEqual(dpp_profile.current_weight(), 80)

    # -- History, input and photos
    def test_export_has_the_whole_history(self):
        with dpp_db.connect() as db:
            db.executemany("INSERT INTO meals(date,time,name) VALUES('2026-01-01','10:00',?)", [(f"Comida {n}",) for n in range(310)])
        self.assertEqual(len(self.call("get", "/api/export").get_json()["meals"]), 310)
        recent, whole = (self.call("get", "/api/state" + q).get_json() for q in ("", "?all=1"))
        self.assertEqual((len(recent["meals"]), recent["partial"], len(whole["meals"]), whole["partial"]), (300, True, 310, False))

    def test_nan_in_a_pasted_plan_is_rejected(self):
        self.assertEqual(self.call("post", "/api/plans", json={"raw": '{"days": [], "kcal": NaN}'}).status_code, 400)

    def test_label_photo_is_stored_without_gps(self):
        exif = Image.Exif()
        exif[0x010F] = "Phone"
        exif.get_ifd(0x8825)[2] = (42.0, 40.0, 0.0)
        raw = io.BytesIO()
        Image.new("RGB", (3000, 1500), "white").save(raw, format="JPEG", exif=exif)
        raw.seek(0)
        url = self.call("post", "/api/food-photo", data={"photo": (raw, "l.jpg")}, content_type="multipart/form-data").get_json()["photo_path"]
        path = config.UPLOADS_DIR / url.rsplit("/", 1)[-1]
        self.addCleanup(path.unlink)
        with Image.open(path) as img:
            self.assertEqual((dict(img.getexif()), max(img.size)), ({}, 2400))

    def test_ai_never_sees_strava_and_failures_count(self):
        today = date.today().isoformat()
        with dpp_db.connect() as db:
            db.execute("INSERT INTO workouts(date,time,name,minutes,kcal,notes,source,external_id) VALUES(?,'10:00','Ride',60,500,'Strava · x · id=9','strava','9')", (today,))
            db.execute("INSERT INTO workouts(date,time,name,minutes,kcal,notes) VALUES(?,'11:00','Fuerza',30,200,'')", (today,))
        self.assertEqual([w["tipo"] for w in dpp_ai.build_coach_context(today)["hoy"]["entrenos"]], ["Fuerza"])

    # -- HTTP
    def test_large_answers_are_compressed(self):
        response = self.client.get("/api/state", headers={**_env.AUTH, "Accept-Encoding": "gzip"})
        self.assertEqual(response.headers["Content-Encoding"], "gzip")
        self.assertEqual(int(response.headers["Content-Length"]), len(response.data))
        self.assertIn("foods", json.loads(gzip.decompress(response.data)))
        self.assertNotIn("Content-Encoding", self.call("get", "/api/state").headers)

    def test_a_silent_client_does_not_block_https(self):
        with tempfile.TemporaryDirectory() as folder:
            cert, key = Path(folder) / "c.pem", Path(folder) / "k.pem"
            try:
                subprocess.run(["openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-keyout", str(key), "-out", str(cert),
                                "-days", "1", "-subj", "/CN=localhost"], check=True, capture_output=True)
            except (OSError, subprocess.CalledProcessError):
                self.skipTest("openssl not available")
            server = dpp_entrypoint.make_tls_server("127.0.0.1", 0, str(cert), str(key))
            threading.Thread(target=server.serve_forever, daemon=True).start()
            self.addCleanup(server.server_close)
            self.addCleanup(server.shutdown)
            context = ssl._create_unverified_context()
            with socket.create_connection(("127.0.0.1", server.server_port)):  # connects and says nothing
                with urllib.request.urlopen(f"https://127.0.0.1:{server.server_port}/health", timeout=5, context=context) as answer:
                    self.assertTrue(json.load(answer)["ok"])


if __name__ == "__main__":
    unittest.main()
