"""Database helpers, schema/seed and state building shared by the routes.

Extracted from app.py without behaviour changes. It must not import ``app``.
"""
from __future__ import annotations

import json
import sqlite3
from datetime import date, datetime
from typing import Any

import dpp_analytics
import dpp_config as config
import dpp_db
import dpp_validate as v
import dpp_week_menu
from dpp_validate import ApiError

DB = config.DB_PATH



def today_iso() -> str:
    return date.today().isoformat()


def now_hm() -> str:
    return datetime.now().strftime("%H:%M")


def con() -> sqlite3.Connection:
    return dpp_db.connect(DB)


def rows(cur) -> list[dict[str, Any]]:
    return [dict(r) for r in cur.fetchall()]


def ensure_schema(db: sqlite3.Connection) -> None:
    db.executescript(
        """
        CREATE TABLE IF NOT EXISTS foods(
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL UNIQUE,
          brand TEXT DEFAULT '',
          kcal REAL NOT NULL DEFAULT 0,
          protein REAL NOT NULL DEFAULT 0,
          carbs REAL NOT NULL DEFAULT 0,
          fat REAL NOT NULL DEFAULT 0,
          sugar REAL NOT NULL DEFAULT 0,
          salt REAL NOT NULL DEFAULT 0,
          typical_g REAL NOT NULL DEFAULT 100,
          purchased INTEGER NOT NULL DEFAULT 0,
          source_note TEXT DEFAULT '',
          notes TEXT DEFAULT '',
          photo_path TEXT DEFAULT '',
          created_at TEXT DEFAULT CURRENT_TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS weights(
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          date TEXT NOT NULL,
          time TEXT NOT NULL,
          kg REAL NOT NULL,
          official INTEGER NOT NULL DEFAULT 0,
          context TEXT DEFAULT '',
          UNIQUE(date,time,kg,context)
        );
        CREATE TABLE IF NOT EXISTS meals(
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          date TEXT NOT NULL,
          time TEXT NOT NULL,
          name TEXT NOT NULL,
          notes TEXT DEFAULT ''
        );
        CREATE TABLE IF NOT EXISTS meal_items(
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          meal_id INTEGER NOT NULL REFERENCES meals(id) ON DELETE CASCADE,
          food_id INTEGER REFERENCES foods(id) ON DELETE SET NULL,
          food_name TEXT NOT NULL,
          grams REAL NOT NULL,
          kcal REAL NOT NULL DEFAULT 0,
          protein REAL NOT NULL DEFAULT 0,
          carbs REAL NOT NULL DEFAULT 0,
          fat REAL NOT NULL DEFAULT 0,
          sugar REAL NOT NULL DEFAULT 0,
          salt REAL NOT NULL DEFAULT 0
        );
        CREATE TABLE IF NOT EXISTS exercises(
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL UNIQUE,
          met REAL NOT NULL DEFAULT 5,
          kcal_per_min REAL NOT NULL DEFAULT 0,
          notes TEXT DEFAULT ''
        );
        CREATE TABLE IF NOT EXISTS workouts(
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          date TEXT NOT NULL,
          time TEXT NOT NULL,
          exercise_id INTEGER REFERENCES exercises(id) ON DELETE SET NULL,
          name TEXT NOT NULL,
          minutes REAL NOT NULL DEFAULT 0,
          distance_km REAL NOT NULL DEFAULT 0,
          kcal REAL NOT NULL DEFAULT 0,
          notes TEXT DEFAULT '',
          UNIQUE(date,time,name,minutes,notes)
        );
        CREATE TABLE IF NOT EXISTS templates(
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL UNIQUE,
          notes TEXT DEFAULT '',
          kind TEXT NOT NULL DEFAULT 'meal',
          payload TEXT NOT NULL DEFAULT '{}'
        );
        CREATE TABLE IF NOT EXISTS plans(
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL,
          payload TEXT NOT NULL,
          created_at TEXT DEFAULT CURRENT_TIMESTAMP
        );
        """
    )
    # Migración ligera: bases creadas antes de v12 no tenían foto asociada.
    cols = [r[1] for r in db.execute("PRAGMA table_info(foods)").fetchall()]
    if "photo_path" not in cols:
        db.execute("ALTER TABLE foods ADD COLUMN photo_path TEXT DEFAULT ''")


def upsert_food(db: sqlite3.Connection, f: dict[str, Any]) -> None:
    f.setdefault("photo_path", "")
    f.setdefault("barcode", "")
    db.execute(
        """
        INSERT INTO foods(name,brand,kcal,protein,carbs,fat,sugar,salt,typical_g,purchased,source_note,notes,photo_path,barcode)
        VALUES(:name,:brand,:kcal,:protein,:carbs,:fat,:sugar,:salt,:typical_g,:purchased,:source_note,:notes,:photo_path,:barcode)
        ON CONFLICT(name) DO UPDATE SET
          brand=excluded.brand,kcal=excluded.kcal,protein=excluded.protein,carbs=excluded.carbs,
          fat=excluded.fat,sugar=excluded.sugar,salt=excluded.salt,typical_g=excluded.typical_g,
          purchased=excluded.purchased,source_note=excluded.source_note,notes=excluded.notes,
          photo_path=COALESCE(NULLIF(excluded.photo_path,''), foods.photo_path),
          barcode=COALESCE(NULLIF(excluded.barcode,''), foods.barcode)
        """,
        f,
    )


def seed_food_if_missing(db: sqlite3.Connection, f: dict[str, Any]) -> None:
    """Seed data never overwrites foods the user may have edited."""
    if not db.execute("SELECT 1 FROM foods WHERE name=?", (f["name"],)).fetchone():
        upsert_food(db, dict(f))


def get_food(db: sqlite3.Connection, name: str) -> dict[str, Any]:
    r = db.execute("SELECT * FROM foods WHERE name=?", (name,)).fetchone()
    if not r:
        raise KeyError(name)
    return dict(r)


def calc_item(food: dict[str, Any], grams: float) -> dict[str, Any]:
    f = float(grams) / 100.0
    return {
        "food_id": food.get("id"),
        "food_name": food["name"],
        "grams": round(float(grams), 1),
        "kcal": round(float(food["kcal"]) * f, 1),
        "protein": round(float(food["protein"]) * f, 1),
        "carbs": round(float(food.get("carbs", 0)) * f, 1),
        "fat": round(float(food.get("fat", 0)) * f, 1),
        "sugar": round(float(food.get("sugar", 0)) * f, 1),
        "salt": round(float(food.get("salt", 0)) * f, 2),
    }


def totals(items: list[dict[str, Any]]) -> dict[str, float]:
    return {
        "kcal": round(sum(float(i.get("kcal", 0)) for i in items), 1),
        "protein": round(sum(float(i.get("protein", 0)) for i in items), 1),
        "carbs": round(sum(float(i.get("carbs", 0)) for i in items), 1),
        "fat": round(sum(float(i.get("fat", 0)) for i in items), 1),
        "sugar": round(sum(float(i.get("sugar", 0)) for i in items), 1),
        "salt": round(sum(float(i.get("salt", 0)) for i in items), 2),
    }


def _insert_meal_items(db: sqlite3.Connection, meal_id: int, items: list[dict[str, Any]]) -> None:
    for it in items:
        db.execute(
            """INSERT INTO meal_items(meal_id,food_id,food_name,grams,kcal,protein,carbs,fat,sugar,salt)
               VALUES(?,?,?,?,?,?,?,?,?,?)""",
            (meal_id, it.get("food_id"), it["food_name"], it["grams"], it["kcal"], it["protein"], it["carbs"], it["fat"], it["sugar"], it["salt"]),
        )


def _client_id(d: dict[str, Any]) -> str | None:
    """Optional idempotency key sent by the offline queue (None when absent)."""
    return v.text(d.get("client_id"), 64) or None


def _existing_by_client_id(db: sqlite3.Connection, table: str, cid: str | None) -> int | None:
    if not cid:
        return None
    row = db.execute(f"SELECT id FROM {table} WHERE client_id=?", (cid,)).fetchone()
    return int(row["id"]) if row else None


def create_meal(db: sqlite3.Connection, meal: dict[str, Any], items: list[dict[str, Any]]) -> int:
    """Always creates a new meal (two identical meals at the same minute are both kept)."""
    try:
        cur = db.execute(
            "INSERT INTO meals(date,time,name,notes,client_id) VALUES(?,?,?,?,?)",
            (meal["date"], meal["time"], meal["name"], meal.get("notes", ""), meal.get("client_id")),
        )
    except sqlite3.IntegrityError:
        # Only possible if migration 1 could not drop the legacy UNIQUE constraint.
        raise ApiError("Ya existe una comida idéntica a esa hora; cambia la hora o las notas", 409) from None
    meal_id = int(cur.lastrowid)
    _insert_meal_items(db, meal_id, items)
    return meal_id


def insert_meal(db: sqlite3.Connection, meal: dict[str, Any], items: list[dict[str, Any]]) -> int:
    """Idempotent insert used by seed/local scripts: reuses an identical existing meal."""
    row = db.execute(
        "SELECT id FROM meals WHERE date=? AND time=? AND name=? AND notes=? ORDER BY id LIMIT 1",
        (meal["date"], meal["time"], meal["name"], meal.get("notes", "")),
    ).fetchone()
    if not row:
        return create_meal(db, meal, items)
    meal_id = int(row["id"])
    existing = db.execute("SELECT COUNT(*) c FROM meal_items WHERE meal_id=?", (meal_id,)).fetchone()["c"]
    if existing == 0:
        _insert_meal_items(db, meal_id, items)
    return meal_id


def insert_meal_by_names(db: sqlite3.Connection, date_: str, time_: str, name: str, notes: str, pairs: list[tuple[str, float]]) -> None:
    items = []
    for food_name, grams in pairs:
        food = get_food(db, food_name)
        items.append(calc_item(food, grams))
    insert_meal(db, {"date": date_, "time": time_, "name": name, "notes": notes}, items)


def seed(db: sqlite3.Connection) -> None:
    foods = [
        # A few everyday foods to start with; the generic catalog (migrations) adds the rest.
        dict(name="Yogur proteico natural", brand="Lácteos", kcal=57, protein=8.5, carbs=4.5, fat=0.5, sugar=4.5, salt=0.13, typical_g=120, purchased=0, source_note="Valores medios orientativos.", notes=""),
        dict(name="Gelatina 0% azúcares", brand="Postres", kcal=2, protein=0, carbs=0.1, fat=0, sugar=0, salt=0.17, typical_g=90, purchased=0, source_note="Valores medios orientativos.", notes=""),
        dict(name="Tortitas de maíz", brand="Despensa", kcal=376, protein=8.2, carbs=80.0, fat=2.0, sugar=1.2, salt=0.85, typical_g=20, purchased=0, source_note="Valores medios orientativos.", notes=""),
        dict(name="Pan integral de centeno", brand="Despensa", kcal=224, protein=8.0, carbs=42.0, fat=3.1, sugar=3.8, salt=1.0, typical_g=42, purchased=0, source_note="Valores medios orientativos.", notes=""),
        dict(name="Jamón cocido extra", brand="Despensa", kcal=105, protein=18.5, carbs=2.0, fat=2.5, sugar=1.0, salt=1.8, typical_g=80, purchased=0, source_note="Valores medios orientativos.", notes=""),
        dict(name="Champiñones laminados", brand="Despensa", kcal=22, protein=3.1, carbs=3.3, fat=0.3, sugar=2.0, salt=0.02, typical_g=200, purchased=0, source_note="Valores medios orientativos.", notes=""),
        dict(name="Edulcorante", brand="Despensa", kcal=0, protein=0, carbs=0, fat=0, sugar=0, salt=0, typical_g=1, purchased=0, source_note="Valores medios orientativos.", notes=""),
        dict(name="Aceite de oliva", brand="Casa", kcal=900, protein=0, carbs=0, fat=100, sugar=0, salt=0, typical_g=5, purchased=0, source_note="Valores medios orientativos.", notes="Pésalo: 5 g es una cucharadita."),
        dict(name="Crema de cacahuete", brand="Casa", kcal=610, protein=25.0, carbs=12.0, fat=50.0, sugar=5.0, salt=0.1, typical_g=15, purchased=0, source_note="Valores medios orientativos.", notes=""),
        dict(name="Plátano", brand="Fruta", kcal=89, protein=1.1, carbs=23.0, fat=0.3, sugar=12.0, salt=0, typical_g=120, purchased=0, source_note="Valores medios orientativos.", notes=""),
        dict(name="Manzana", brand="Fruta", kcal=52, protein=0.3, carbs=14.0, fat=0.2, sugar=10.0, salt=0, typical_g=180, purchased=0, source_note="Valores medios orientativos.", notes=""),
        dict(name="Naranja", brand="Fruta", kcal=47, protein=0.9, carbs=12.0, fat=0.1, sugar=9.0, salt=0, typical_g=180, purchased=0, source_note="Valores medios orientativos.", notes=""),
        dict(name="Pasta seca", brand="Despensa", kcal=360, protein=12.0, carbs=72.0, fat=1.5, sugar=3.0, salt=0.02, typical_g=80, purchased=0, source_note="Valores medios orientativos.", notes="Se pesa en seco."),
        dict(name="Arroz seco", brand="Despensa", kcal=360, protein=7.0, carbs=78.0, fat=0.8, sugar=0.5, salt=0.01, typical_g=80, purchased=0, source_note="Valores medios orientativos.", notes="Se pesa en seco."),
        dict(name="Patata cocida", brand="Casa", kcal=77, protein=2.0, carbs=17.0, fat=0.1, sugar=0.8, salt=0.01, typical_g=300, purchased=0, source_note="Valores medios orientativos.", notes=""),
        dict(name="Guisantes", brand="Casa", kcal=81, protein=5.4, carbs=14.0, fat=0.4, sugar=5.7, salt=0.02, typical_g=100, purchased=0, source_note="Valores medios orientativos.", notes=""),
        dict(name="Patata + guisantes guisados", brand="Preparación casera", kcal=80, protein=3.0, carbs=15.0, fat=0.5, sugar=1.5, salt=0.2, typical_g=300, purchased=0, source_note="Valores medios orientativos.", notes="Apunta el aceite aparte."),
        dict(name="Lentejas guisadas", brand="Casa", kcal=125, protein=7.1, carbs=18.0, fat=2.5, sugar=2.0, salt=0.4, typical_g=300, purchased=0, source_note="Valores medios orientativos.", notes="Si llevan chorizo, apúntalo aparte."),
        dict(name="Chorizo", brand="Casa", kcal=450, protein=22.0, carbs=2.0, fat=38.0, sugar=1.0, salt=3.0, typical_g=20, purchased=0, source_note="Valores medios orientativos.", notes=""),
        dict(name="Huevo entero", brand="Casa", kcal=143, protein=12.6, carbs=0.7, fat=9.5, sugar=0, salt=0.35, typical_g=60, purchased=0, source_note="Valores medios orientativos.", notes="Un huevo mediano pesa unos 60 g."),
        dict(name="Atún al natural", brand="Despensa", kcal=105, protein=24.0, carbs=0, fat=1.0, sugar=0, salt=0.8, typical_g=112, purchased=0, source_note="Valores medios orientativos.", notes=""),
        dict(name="Merluza cocida", brand="Casa", kcal=86, protein=18.0, carbs=0, fat=1.5, sugar=0, salt=0.25, typical_g=200, purchased=0, source_note="Valores medios orientativos.", notes=""),
        dict(name="Café con edulcorante", brand="Casa", kcal=1, protein=0, carbs=0, fat=0, sugar=0, salt=0, typical_g=200, purchased=0, source_note="Valores medios orientativos.", notes=""),
        dict(name="Chocolate onzas estimado", brand="Estimado", kcal=550, protein=6.0, carbs=55.0, fat=32.0, sugar=48.0, salt=0.05, typical_g=20, purchased=0, source_note="Valores medios orientativos.", notes=""),
    ]
    # Catalog, exercises and templates are seeded once, on a fresh database only:
    # later restarts must not resurrect what the user edited or deleted.
    seeded = db.execute("SELECT 1 FROM app_settings WHERE key='seed_done'").fetchone()
    # Generic catalog rows (migration 6) do not count: on a fresh DB they arrive before this seed.
    first_run = not seeded and db.execute("SELECT COUNT(*) FROM foods WHERE COALESCE(brand,'') <> 'Genérico (aprox.)' AND COALESCE(source_note,'') NOT LIKE 'Etiqueta del producto según Open Food Facts%'").fetchone()[0] == 0
    if not seeded:
        db.execute("INSERT OR IGNORE INTO app_settings(key,value) VALUES('seed_done','true')")
    if first_run:
        for f in foods:
            seed_food_if_missing(db, f)

    exercises = [
        ("HIIT", 8.0, 0, "Si tu reloj da las kcal, usa esas."),
        ("Clase funcional", 6.5, 0, "Funcional/gym."),
        ("Core + movilidad", 4.5, 0, "Troncal, movilidad."),
        ("Cinta andando", 3.5, 0, "Andar en cinta."),
        ("Paseo", 3.0, 0, "Al aire libre."),
        ("Bici estática suave", 4.5, 0, "20 min suave/moderado."),
        ("Pádel", 6.0, 0, "Según intensidad."),
        ("Pierna gimnasio", 5.0, 0, "Fuerza pierna."),
        ("Brazo gimnasio", 4.5, 0, "Fuerza tren superior."),
    ]
    for name, met, kcal_per_min, notes in exercises if first_run else []:
        db.execute("INSERT INTO exercises(name,met,kcal_per_min,notes) VALUES(?,?,?,?) ON CONFLICT(name) DO NOTHING", (name, met, kcal_per_min, notes))

    # La app pública no siembra pesos, comidas ni entrenos personales.
    # Los datos privados se mantienen solo en data/dieta.db o se aplican con scripts locales ignorados por git.

    templates = [
        ("Desayuno base", "1 tostada + 15 g crema cacahuete + plátano + yogur", [("Pan integral de centeno", 42), ("Crema de cacahuete", 15), ("Plátano", 120), ("Yogur proteico natural", 120), ("Café con edulcorante", 200)]),
        ("Desayuno sin plátano", "Sin fruta", [("Pan integral de centeno", 42), ("Crema de cacahuete", 15), ("Yogur proteico natural", 120), ("Café con edulcorante", 200)]),
        ("Pasta con pollo y champiñones", "Pasta pesada en seco; pollo en crudo", [("Pasta seca", 80), ("Pechuga de pollo", 200), ("Champiñones laminados", 200), ("Aceite de oliva", 5)]),
        ("Arroz con pollo y guisantes", "Para llevar", [("Arroz seco", 80), ("Pechuga de pollo", 200), ("Champiñones laminados", 150), ("Guisantes", 80), ("Aceite de oliva", 5)]),
        ("Huevos con champiñones y jamón", "Cena rápida post-entreno", [("Huevo entero", 120), ("Champiñones laminados", 200), ("Jamón cocido extra", 80), ("Aceite de oliva", 5)]),
        ("Yogur con manzana", "Ligera y con proteína", [("Yogur proteico natural", 120), ("Manzana", 180)]),
        ("Lentejas con chorizo", "Plato único", [("Lentejas guisadas", 300), ("Chorizo", 20)]),
    ]
    for name, notes, items in templates if first_run else []:
        payload = json.dumps({"items": [{"food": n, "grams": g} for n, g in items]}, ensure_ascii=False)
        db.execute("INSERT INTO templates(name,notes,kind,payload) VALUES(?,?,?,?) ON CONFLICT(name) DO NOTHING", (name, notes, "meal", payload))

    plan = {
        "name": "Semana base sencilla",
        "notes": "Pasta/arroz en seco. Pollo en crudo. Aceite 5 g normal, 10 g máximo.",
        "days": [
            {"day": "Día de entreno", "breakfast": "Desayuno base", "lunch": "80 g pasta seca + 200 g pollo + champiñones", "snack": "Yogur + fruta", "dinner": "2 huevos + champiñones + jamón cocido"},
            {"day": "Oficina", "breakfast": "Desayuno base", "lunch": "Arroz con pollo y guisantes", "snack": "Queso fresco batido o yogur", "dinner": "Pollo/huevos + champiñones"},
            {"day": "Día normal", "breakfast": "Desayuno base", "lunch": "Pasta/arroz + atún/pollo", "snack": "Fruta + yogur", "dinner": "Cena proteica sin pan extra"},
        ],
    }
    if db.execute("SELECT COUNT(*) c FROM plans").fetchone()["c"] == 0:
        db.execute("INSERT INTO plans(name,payload) VALUES(?,?)", (plan["name"], json.dumps(plan, ensure_ascii=False)))


def init_db() -> None:
    dpp_db.ensure_rollback_journal(DB)
    with con() as db:
        ensure_schema(db)
    # Versioned migrations (backs up an existing database first).
    applied = dpp_db.migrate(DB)
    if applied:
        print(f"[DPP] database migrated: {applied}")
    with con() as db:
        seed(db)


def meal_with_items(db: sqlite3.Connection, m: sqlite3.Row) -> dict[str, Any]:
    d = dict(m)
    its = rows(db.execute("SELECT * FROM meal_items WHERE meal_id=? ORDER BY id", (m["id"],)))
    d["items"] = its
    d["totals"] = totals(its)
    return d


def build_state(limit: int | None = 300) -> dict[str, Any]:
    """What the UI needs to draw everything; ``limit=None`` (export) returns the whole history."""
    cut = -1 if limit is None else limit
    with con() as db:
        foods = rows(db.execute("SELECT * FROM foods ORDER BY purchased DESC, name COLLATE NOCASE"))
        exercises = rows(db.execute("SELECT * FROM exercises ORDER BY name COLLATE NOCASE"))
        weights = rows(db.execute("SELECT * FROM weights ORDER BY date DESC, time DESC, id DESC LIMIT ?", (cut,)))
        meals = []
        by_meal: dict[int, list[dict[str, Any]]] = {}
        for r in db.execute("SELECT * FROM meals ORDER BY date DESC, time DESC, id DESC LIMIT ?", (cut,)).fetchall():
            d = dict(r)
            d["items"] = by_meal.setdefault(r["id"], [])
            meals.append(d)
        if by_meal:  # one query for all items instead of one per meal
            wanted = "SELECT id FROM meals ORDER BY date DESC, time DESC, id DESC LIMIT ?"
            for it in rows(db.execute(f"SELECT * FROM meal_items WHERE meal_id IN ({wanted}) ORDER BY id", (cut,))):
                by_meal[it["meal_id"]].append(it)
        for d in meals:
            d["totals"] = totals(d["items"])
        workouts = rows(db.execute("SELECT * FROM workouts ORDER BY date DESC, time DESC, id DESC LIMIT ?", (-1 if limit is None else 1000,)))
        templates = rows(db.execute("SELECT * FROM templates ORDER BY name COLLATE NOCASE"))
        plans = rows(db.execute("SELECT * FROM plans ORDER BY id DESC LIMIT ?", (-1 if limit is None else 1,)))
        week_menu = dpp_week_menu.read(db)
        incomplete_days = dpp_analytics.incomplete_days(db)
    return {"today": today_iso(), "now": now_hm(), "foods": foods, "exercises": exercises, "weights": weights, "meals": meals, "partial": limit is not None and limit in (len(meals), len(weights)), "workouts": workouts, "templates": templates, "plans": plans, "week_menu": week_menu, "incomplete_days": incomplete_days}


