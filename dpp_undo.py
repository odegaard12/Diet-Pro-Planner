"""Undo of a deletion. The deleted rows wait in memory for a few minutes, exactly as they were; nothing deleted is kept on disk."""
from __future__ import annotations

import secrets
import sqlite3
import threading
import time
from typing import Any

import dpp_db
import dpp_photos
import dpp_validate as v
from dpp_strava_legacy import unignore_strava_ids
from dpp_validate import ApiError
from flask import jsonify

KINDS = ("meals", "workouts", "weights", "foods", "activity_plans", "templates")
KEEP_SECONDS, KEEP_MAX = 600, 20
_bin: dict[str, dict[str, Any]] = {}
_lock = threading.Lock()


def delete(db: sqlite3.Connection, kind: str, item_id: int) -> str | None:
    """Delete one record and return the token that brings it back (None: there was nothing to delete)."""
    assert kind in KINDS
    row = db.execute(f"SELECT * FROM {kind} WHERE id=?", (item_id,)).fetchone()
    if row is None:
        return None
    items = [dict(r) for r in db.execute("SELECT * FROM meal_items WHERE meal_id=? ORDER BY id", (item_id,))] if kind == "meals" else []
    used_in = [r[0] for r in db.execute("SELECT id FROM meal_items WHERE food_id=?", (item_id,))] if kind == "foods" else []
    photo = dpp_photos.read_photo(kind, item_id) if kind in ("foods", "templates") else None
    db.execute(f"DELETE FROM {kind} WHERE id=?", (item_id,))
    token = secrets.token_hex(8)
    with _lock:
        for old in [t for t, x in _bin.items() if time.monotonic() - x["at"] > KEEP_SECONDS] + list(_bin)[: max(0, len(_bin) - KEEP_MAX + 1)]:
            _bin.pop(old, None)
        _bin[token] = {"at": time.monotonic(), "kind": kind, "row": dict(row), "items": items, "strava": [], "used_in": used_in, "photo": photo}
    return token


def remember_strava(token: str | None, ids: list[str]) -> None:
    """These activities went to the "never import again" list with the workout: undoing takes them out."""
    with _lock:
        if token in _bin:
            _bin[token]["strava"] = ids


def _insert(db: sqlite3.Connection, table: str, row: dict[str, Any]) -> int:
    names = [k for k in row if k != "id"]  # a new id: SQLite may have given the old one to a later record
    marks = ",".join("?" * len(names))
    return int(db.execute(f"INSERT INTO {table}({','.join(map(dpp_db.qident, names))}) VALUES({marks})", [row[k] for k in names]).lastrowid)


def register_undo_routes(app) -> None:
    @app.post("/api/undo")
    def api_undo():
        token = v.text(v.json_body().get("token"), 40)
        with _lock:
            saved = _bin.pop(token, None)
        if not saved or time.monotonic() - saved["at"] > KEEP_SECONDS:
            raise ApiError("Ya no se puede deshacer", 410)
        try:
            with dpp_db.connect() as db:
                new_id = _insert(db, saved["kind"], saved["row"])
                for item in saved["items"]:
                    known = db.execute("SELECT 1 FROM foods WHERE id=?", (item["food_id"],)).fetchone()
                    _insert(db, "meal_items", {**item, "meal_id": new_id, "food_id": item["food_id"] if known else None})
                for meal_item in saved["used_in"]:
                    db.execute("UPDATE meal_items SET food_id=? WHERE id=? AND food_id IS NULL", (new_id, meal_item))
        except sqlite3.IntegrityError as exc:
            raise ApiError("Ese registro ya existe", 409) from exc
        unignore_strava_ids(saved["strava"])
        if saved["photo"]:
            dpp_photos.write_photo(saved["kind"], new_id, saved["photo"])
        return jsonify({"ok": True, "id": new_id})
