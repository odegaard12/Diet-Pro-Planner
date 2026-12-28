"""Build the public site: the presentation page (landing/) and, in demo/, the real web app with invented data. No server needed.

    python scripts/build_demo.py site

The published copy is the branch gh-pages, which only holds the result.

The app runs once against a throwaway data folder, its answers are saved to api.json, and demo.js answers fetch() from
that file. Nothing here belongs to a real person: every meal, weight and workout below is made up.
"""
from __future__ import annotations

import json
import os
import random
import re
import shutil
import sys
import tempfile
from datetime import date, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DAYS = 75
AUTH = {"Authorization": "Bearer demo-build"}

DEMO_JS = """/* Demo without a server: answers come from api.json, the clock stops on the day it was built and nothing is saved. */
{
  const Real = Date, gap = Real.now() - +new Real('%sT18:10:00');
  globalThis.Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(Real.now() - gap); } static now() { return Real.now() - gap; } };
  delete Navigator.prototype.serviceWorker;
  const real = globalThis.fetch.bind(globalThis), NO = 'Esto es una demostración: aquí no se guarda nada.';
  const reply = (d, status = 200) => new Response(JSON.stringify(d), {status, headers: {'Content-Type': 'application/json'}});
  const saved = real('api.json').then((r) => r.json());
  globalThis.fetch = async (url, o) => {
    if (typeof url !== 'string' || !url.startsWith('/')) return real(url, o);
    if (o?.method && o.method !== 'GET') return reply({error: NO}, 403);
    const d = (await saved)[url];
    return d ? reply(d) : reply({error: url.startsWith('/api/foods/') ? 'La búsqueda en internet no funciona en la demostración.' : 'La demostración no tiene datos de esas fechas.'}, 404);
  };
  addEventListener('click', (e) => { if (e.target.closest?.('a[href^="/api/"]')) { e.preventDefault(); toast(NO); } }, true);
  // inside the presentation page the text next to it already says what this is, and the first picture has no notice
  if (self !== top) document.documentElement.classList.add('embed');
  addEventListener('DOMContentLoaded', () => document.body.insertAdjacentHTML('afterbegin',
    '<style>#btnLogout,.embed .demo-note{display:none}.demo-note{margin:0;padding:8px 14px;text-align:center;font-size:14px;color:var(--text-2);border-bottom:1px solid var(--border)}.demo-note a{color:var(--primary)}</style><p class="demo-note">Demo con datos inventados · <a href="https://github.com/odegaard12/Diet-Pro-Planner">Ver en GitHub</a></p>'));
}
"""

WORKOUTS = {0: ("Pierna gimnasio", 55, 0, 290), 2: ("Pádel", 90, 0, 520), 4: ("Carrera suave", 42, 6.8, 430), 6: ("Paseo", 60, 4.9, 210)}
WEEK = [(0, "Fuerza", "Pierna y core", 55, 0), (2, "Pádel", "Partido con amigos", 90, 0),
        (4, "Carrera", "Rodaje suave", 40, 6.5), (6, "Caminata", "Paseo largo", 60, 5)]
PANTRY = [("Pechuga de pollo", "protein", "ok", "600 g"), ("Huevos", "protein", "ok", "8 unidades"), ("Salmón", "protein", "out", ""),
          ("Garbanzos cocidos", "carb", "ok", "2 botes"), ("Arroz blanco", "carb", "ok", ""), ("Tomate", "vegetable", "low", ""),
          ("Calabacín", "vegetable", "ok", ""), ("Plátano", "fruit", "low", ""), ("Yogur proteico natural", "dairy", "ok", "4 unidades")]


def fill(call) -> None:
    dice, today = random.Random(11), date.today()
    call("put", "/api/profile", {"sex": "female", "birth_year": today.year - 34, "height_cm": 168, "start_weight_kg": 73, "goal_weight_kg": 64,
                                 "activity_level": "light", "kcal_mode": "manual", "kcal_base_target": 1750, "protein_mode": "fixed", "protein_target_g": 105})
    recipes: dict[str, list] = {}
    for t in call("get", "/api/state")["templates"]:
        payload = json.loads(t["payload"])
        recipes.setdefault(payload.get("category") or "", []).append((t["name"], payload["items"], t["id"]))
    for back in range(DAYS, -1, -1):
        day = today - timedelta(days=back)
        for kind, hour in (("desayuno", "08:10"), ("comida", "14:15"), ("merienda", "17:30"), ("cena", "21:00")):
            if (back == 0 and kind in ("merienda", "cena")) or dice.random() < .03:
                continue
            name, items, _ = dice.choice(recipes[kind][:18])
            items = [{"food_name": i["food"], "grams": round(i["grams"] * 1.22)} for i in items]
            call("post", "/api/meals", {"date": day.isoformat(), "time": hour, "name": name, "items": items})
        if back % 2 == 0:
            call("post", "/api/weights", {"date": day.isoformat(), "time": "07:30", "kg": round(68.2 + back * .062 + dice.uniform(-.35, .35), 1), "official": True,
                                          "waist": round(82 + back * .05, 1) if back % 14 == 0 else None})
        if day.weekday() in WORKOUTS and back and dice.random() < .85:
            name, minutes, km, kcal = WORKOUTS[day.weekday()]
            k = dice.uniform(.88, 1.12)
            call("post", "/api/workouts", {"date": day.isoformat(), "time": "19:00", "name": name, "minutes": round(minutes * k), "distance_km": round(km * k, 1), "kcal": round(kcal * k)})
    monday = today - timedelta(days=today.weekday())
    for week in (-7, 0):
        for off, sport, title, minutes, km in WEEK:
            call("post", "/api/activity-plan", {"date": (monday + timedelta(days=week + off)).isoformat(), "time": "19:00", "sport_type": sport, "title": title, "minutes": minutes, "distance_km": km, "intensity": "moderate"})
    slots = (("breakfast", "desayuno", 1.5), ("lunch", "comida", 1.25), ("snack", "merienda", 1), ("dinner", "cena", 1.25))
    week = {slot: dice.sample(recipes[kind][:40], 7) for slot, kind, _ in slots}
    per_100 = {f["name"]: f["kcal"] for f in call("get", "/api/state")["foods"]}

    def menu_day(n: int) -> dict:  # portions scaled to the 1750 kcal target, like the app's own proposal
        base = sum(per_100.get(i["food"], 0) * i["grams"] / 100 * x for slot, _, x in slots for i in week[slot][n][1])
        return {slot: {"t": week[slot][n][2], "x": max(.5, round(x * 1750 / (base or 1750) * 4) / 4)} for slot, _, x in slots}

    call("post", "/api/week-menu", {"days": {(today + timedelta(days=n)).isoformat(): menu_day(n) for n in range(7)},
                                    "done": {"Zanahoria": True, "Cebolla": True}, "extra": {"Café": True}})
    call("post", "/api/pantry/v2", {"items": [{"name": n, "category": c, "stock": s, "available": s != "out", "notes": q} for n, c, s, q in PANTRY]})


def build(out: Path) -> None:
    data = Path(tempfile.mkdtemp(prefix="dpp-demo-"))
    for key in ("DPP_DB", "DPP_DB_PATH", "DPP_PANTRY", "DPP_BACKUP_DIR", "ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN", "DPP_AI_PROVIDER", "STRAVA_CLIENT_ID", "STRAVA_CLIENT_SECRET"):
        os.environ.pop(key, None)
    os.environ.update(DPP_DATA_DIR=str(data), DPP_AUTH_TOKEN="demo-build", DPP_DISABLE_BACKGROUND_JOBS="1", DPP_OFF_ENABLED="0")
    sys.path.insert(0, str(ROOT))
    import dpp_entrypoint
    client = dpp_entrypoint.app.test_client()

    def call(method: str, path: str, body=None):
        r = getattr(client, method)(path, headers=AUTH, **({} if body is None else {"json": body}))
        if r.status_code >= 400:
            raise SystemExit(f"{method} {path}: {r.status_code} {r.get_data(as_text=True)[:200]}")
        return r.get_json()

    fill(call)
    today = date.today()
    monday = today - timedelta(days=today.weekday())
    reads = ["/health", "/api/state", "/api/profile", "/api/pantry/v2", "/api/ai/status", "/api/backup", "/api/data-audit",
             "/api/integrations/strava/config", "/api/integrations/strava/diagnostics", "/api/strava/status", "/api/strava/auto-status"]
    reads += [f"/api/analytics/overview?days={n}" for n in (30, 60, 90, 180)]
    reads += [f"/api/activity-plan?from={monday + timedelta(days=7 * w)}&to={monday + timedelta(days=7 * w + 6)}" for w in range(-10, 3)]
    reads += [f"/api/{kind}/day?date={today - timedelta(days=n)}" for n in range(DAYS + 1) for kind in ("smart-coach", "food-intel")]
    answers = json.dumps({path: call("get", path) for path in reads}, ensure_ascii=False, separators=(",", ":"))
    leak = re.search(re.escape(data.name) + r"|/home/|[A-Z]:\\\\|\b(?:192\.168|10\.\d+)\.\d+\.\d+", answers)
    if leak:
        raise SystemExit(f"the demo would publish something local: {answers[max(0, leak.start() - 80):leak.end() + 40]}")

    shutil.copytree(ROOT / "landing", out, dirs_exist_ok=True)
    (out / ".nojekyll").touch()
    out /= "demo"
    shutil.copytree(ROOT / "static", out / "static", dirs_exist_ok=True, ignore=shutil.ignore_patterns("index.html", "sw.js", "weight-2.*", "*.webmanifest"))
    page = (ROOT / "static" / "index.html").read_text("utf-8")
    page = re.sub(r"\s*<link rel=\"manifest\"[^>]*>", "", page).replace('"/static/', '"static/')
    page = page.replace("<link rel=\"stylesheet\"", "<script src=\"demo.js\"></script>\n  <link rel=\"stylesheet\"", 1)
    (out / "index.html").write_text(page, "utf-8")
    (out / "demo.js").write_text(DEMO_JS % today, "utf-8")
    (out / "api.json").write_text(answers, "utf-8")
    shutil.rmtree(data, ignore_errors=True)
    print(f"demo in {out}: {len(reads)} answers, {len(answers) // 1024} KB")


if __name__ == "__main__":
    build(Path(sys.argv[1] if len(sys.argv) > 1 else "site"))
