"""Menu by date and shopping list: one JSON document in ``app_settings`` (key ``week_menu``).

    {"days": {"2027-01-04": {"lunch": {"t": 12, "x": 1.25}}},   # t = template id, x = portion
     "done": {"Tomate": "2027-01-04"},                          # ticked while shopping, and when
     "extra": ["Papel de cocina"]}                              # added by hand

A POST only carries what changed, so two phones do not undo each other and a change made without coverage can be sent later.
"""
from __future__ import annotations

import json
import sqlite3
from datetime import date, timedelta
from typing import Any

import dpp_db
import dpp_validate as v
from dpp_validate import ApiError
from flask import jsonify

SLOTS = ("breakfast", "lunch", "snack", "dinner")
KEEP_DAYS, AHEAD_DAYS, DONE_DAYS, MAX_NAMES = 14, 60, 6, 200


def _object(value: Any, field: str) -> dict[str, Any]:
    if value is None:
        return {}
    if not isinstance(value, dict) or len(value) > MAX_NAMES:
        raise ApiError(f"{field} no válido")
    return value


def read(db: sqlite3.Connection) -> dict[str, Any]:
    row = db.execute("SELECT value FROM app_settings WHERE key='week_menu'").fetchone()
    try:
        saved = json.loads(row["value"]) if row else {}
    except ValueError:
        saved = {}
    saved = saved if isinstance(saved, dict) else {}
    return {"days": saved.get("days") or {}, "done": saved.get("done") or {}, "extra": saved.get("extra") or []}


def merge(menu: dict[str, Any], change: dict[str, Any], recipes: set[int], today: date) -> dict[str, Any]:
    """The saved menu plus one change. ``null`` empties a slot; ``false`` unticks a product or removes an extra."""
    days = {d: dict(slots) for d, slots in menu["days"].items()}
    first, last = str(today - timedelta(days=KEEP_DAYS)), str(today + timedelta(days=AHEAD_DAYS))
    for raw, slots in _object(change.get("days"), "days").items():
        day = v.iso_date(raw or "-")
        if day > last:
            raise ApiError(f"El menú llega como mucho a {AHEAD_DAYS} días")
        for slot, dish in _object(slots, "días").items():
            if slot not in SLOTS:
                raise ApiError("Comida del día no válida")
            if dish is None:
                days.setdefault(day, {}).pop(slot, None)
                continue
            dish = _object(dish, "plato")
            recipe = v.integer_id(dish.get("t"), "receta")
            if recipe not in recipes:
                raise ApiError("Esa receta ya no existe")
            days.setdefault(day, {})[slot] = {"t": recipe, "x": round(v.number(dish.get("x"), "ración", default=1, minimum=0.25, maximum=6), 2)}
    done, extra = dict(menu["done"]), list(menu["extra"])
    for raw, on in _object(change.get("done"), "done").items():
        name = v.text(raw, 120)
        if name and on:
            done[name] = str(today)
        else:
            done.pop(name, None)
    for raw, on in _object(change.get("extra"), "extra").items():
        name = v.text(raw, 60)
        if name and on and name not in extra:
            extra.append(name)
        elif not on and name in extra:
            extra.remove(name)
            done.pop(name, None)
    if len(extra) > MAX_NAMES:
        raise ApiError("La lista de la compra está llena")
    recent = str(today - timedelta(days=DONE_DAYS))
    return {"days": {d: s for d, s in sorted(days.items()) if s and d >= first},
            "done": {n: d for n, d in done.items() if d >= recent}, "extra": extra}


def register_week_menu_routes(app) -> None:
    @app.post("/api/week-menu")
    def week_menu_save():
        change = v.json_body()
        with dpp_db.connect() as db:
            db.execute("BEGIN IMMEDIATE")  # read and write as one step: two phones may save at once
            recipes = {int(r["id"]) for r in db.execute("SELECT id FROM templates")}
            menu = merge(read(db), change, recipes, date.today())
            db.execute("INSERT INTO app_settings(key,value,updated_at) VALUES('week_menu',?,CURRENT_TIMESTAMP) "
                       "ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=CURRENT_TIMESTAMP", (v.strict_json(menu),))
        return jsonify({"ok": True, "week_menu": menu})
