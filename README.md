<div align="center">

<img src="static/icon-192.png" width="96" alt="Diet Pro Planner logo">

# Diet Pro Planner

**Your nutrition, weight and training cockpit — self-hosted, private, phone-first.**

**[See what it does](https://odegaard12.github.io/Diet-Pro-Planner/)** or **[try the demo](https://odegaard12.github.io/Diet-Pro-Planner/demo/)** with invented data, no sign-in; nothing you do there is saved.

[![CI](https://github.com/odegaard12/Diet-Pro-Planner/actions/workflows/ci.yml/badge.svg)](https://github.com/odegaard12/Diet-Pro-Planner/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/odegaard12/Diet-Pro-Planner?color=fb923c)](https://github.com/odegaard12/Diet-Pro-Planner/releases)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Local-first](https://img.shields.io/badge/data-stays%20on%20your%20server-167D62)](#privacy)

<img src="docs/screenshots/resumen.png" width="125" alt="Hoy: week strip, daily balance and tiles">&nbsp;
<img src="docs/screenshots/tu-dia.png" width="125" alt="The day as a timeline with the Coach">&nbsp;
<img src="docs/screenshots/comidas.png" width="125" alt="Logging a meal: foods, grams and the total next to the save button">&nbsp;
<img src="docs/screenshots/alimentos.png" width="125" alt="Foods: search, filters and Spanish supermarket products">&nbsp;
<img src="docs/screenshots/deporte.png" width="125" alt="Sport: weekly totals and workout history">&nbsp;
<img src="docs/screenshots/progreso.png" width="125" alt="Progress: trend, real rate and goal date">&nbsp;
<img src="docs/screenshots/historial.png" width="125" alt="History grouped by day with totals">&nbsp;
<img src="docs/screenshots/recetas.png" width="125" alt="Recipes: filters, search and a recipe ready to log">&nbsp;
<img src="docs/screenshots/recetas-lista.png" width="125" alt="Recipe list with photo, time, difficulty and the healthy badge">&nbsp;
<img src="docs/screenshots/menu.png" width="125" alt="Weekly menu with calories and protein per day">&nbsp;
<img src="docs/screenshots/compra.png" width="125" alt="Shopping list grouped as in the shop">

<sub>Screenshots use demo data. The interface is in Spanish.</sub>

</div>

---

Diet Pro Planner runs on a Raspberry Pi (or any Docker host) and turns what you eat, weigh and train into one clear
daily view: how many calories you have left, whether protein is on track, how your trend weight is moving and what
to eat next. Everything lives on your own server.

## At a glance

| | |
| --- | --- |
| **Current version** | v0.11.0 (see [`CHANGELOG.md`](CHANGELOG.md)) |
| **Runs on** | Docker on a Raspberry Pi or any Linux host · Flask + SQLite · no build step for the front end |
| **Use it on** | Phone (installable web app, iPhone and Android) and desktop browser, interface in Spanish |
| **Quality** | 215 Python tests, 37 JavaScript tests, lint, CodeQL, `pip-audit`, privacy and front-end guards and a real Docker smoke test on every pull request |
| **Design** | One flat, phone-first style across all pages: underline tabs, hairline rows, 44-48 px touch targets and one orange action per screen. Also checked in WebKit with an iPhone profile (no sideways overflow, no field under 16 px so iOS never zooms). |
| **Data** | Stays on your server; nothing leaves unless you switch an integration on |

## Features

| | |
| --- | --- |
| **Today at a glance** | Week strip, daily balance (kcal left, intake by meal, workout), protein / weight / sport / rate tiles with mini charts, and your day as a timeline. |
| **Fast logging** | Search your catalog, load templates, change grams and save; repeat any meal with one tap. Barcode (type the digits, or scan where the browser allows it) and name search via Open Food Facts, label OCR on-device. |
| **Spanish catalog** | About 150 generic ingredients plus ~490 own-brand products from Mercadona (Hacendado), Carrefour, Dia, Eroski, Alcampo, Consum and Lidl (Milbona), with barcode and label values. Search-first list with Todos / Míos / Supermercado / Genéricos filters. |
| **Recipes** | 180+ guided recipes (steps, time, difficulty, kitchen timer) made of catalog ingredients. Filter by type, time, difficulty, **what you have at home** (your Pantry) and **only healthy ones**; every verdict shows its rules (per serving: ≤650 kcal, ≥15 g protein, ≤25 g sugar, ≤2.5 g salt, ≤15 g oil; indicative, not medical advice). Change the grams and save in two taps. Add your own photo from the phone camera. |
| **Smart Coach** | Suggests the next meal from what is actually in your pantry and what the day still needs; works without AI. |
| **Weekly menu and shopping list** | Proposes the next 7 days from the recipes: close to your calories and protein, without repeating dishes and sharing ingredients to buy less. Change, swap or resize any dish and log it with one tap. The shopping list adds up what is missing at home, grouped as in the shop; ticks also work without coverage, and what you bought goes to the Pantry. |
| **Real progress** | Trend weight, real kg/week, goal date and measured TDEE from your own data; adherence, weekly and monthly tables, and the year in one sentence. |
| **Sport** | Strava import with auto-sync, manual workouts, planned vs real training week. |
| **Goals** | Your own targets (manual, formula or adaptive calories) instead of hard-coded values. |
| **Optional AI (BYOK)** | Claude or a local Ollama for coaching and label reading; off by default. |
| **Web app** | Installable on the phone, dark theme, home-screen shortcuts. Offline it opens with the last data seen, and meals, weights, workouts and menu or shopping changes made without connection are sent when the server is reachable again (over HTTPS, see below). |
| **Safe data** | Versioned migrations with automatic backups, daily copies, SQLite download and CSV export. Recipe and product photos live in `data/photos/` (private, EXIF stripped) and are **not** included in the SQLite backups. |
| **Data review** | A read-only check in Ajustes that spots typos (a weight that jumps, a 5000 g portion), foods whose macros do not add up, templates with missing foods and old backups. |

## Navigation

Five sections, the same on desktop (sidebar) and phone (bottom bar); the pages inside a section are tabs at the top.

| Section | Tabs |
| --- | --- |
| **Hoy** | Day summary, timeline and Coach |
| **Comidas** | Apuntar · Recetas · Alimentos · Despensa · Menú (Semana, Compra, Menú escrito) |
| **Deporte** | Entrenos · Semana · Strava |
| **Progreso** | Tendencias · Peso · Historial (meals and workouts grouped by day, with daily totals) |
| **Ajustes** | Objetivos, Ayuda, Exportar datos, Salir |

## Quick start

```bash
git clone https://github.com/odegaard12/Diet-Pro-Planner.git
cd Diet-Pro-Planner
cp .env.example .env          # set DPP_AUTH_TOKEN (long random string) or a user + password
docker compose up -d --build
```

Open `http://<your-server>:8099`, sign in and add it to your phone's home screen.

Update to a new release:

```bash
git pull && docker compose build --pull && docker compose up -d --remove-orphans
```

Before migrating the database the app writes a backup to `data/backups/`.

## Configuration

All settings live in `.env` (see [`.env.example`](.env.example)):

| Variable | Purpose |
| --- | --- |
| `DPP_AUTH_TOKEN` | Login token (and bearer token for automation) |
| `DPP_ADMIN_USER`, `DPP_ADMIN_PASSWORD_HASH` | Optional user + password login (`python -m dpp_security hash-password`) |
| `STRAVA_*` | Optional Strava OAuth app |
| `ANTHROPIC_API_KEY`, `DPP_AI_*` | Optional AI (bring your own key); `DPP_AI_DAILY_LIMIT` caps calls per day |
| `DPP_OFF_ENABLED`, `DPP_OFF_COUNTRY` | Open Food Facts lookups |
| `DPP_BACKUP_KEEP` | Daily backups kept (0 disables) |
| `DPP_COOKIE_SECURE`, `DPP_TRUSTED_PROXIES` | Behind HTTPS / a reverse proxy |
| `DPP_TLS_CERT`, `DPP_TLS_KEY`, `DPP_TLS_PORT` | Optional second port with HTTPS (default 8443). Browsers only keep a web app for offline use over HTTPS, so on a home network either use this with a certificate your phone trusts or put a reverse proxy in front. |
| `TZ` | Local time zone (set in `docker-compose.yml`) |

More: session lifetimes, request limits and Docker hardening in [`docs/security.md`](docs/security.md).

## Privacy

- Food logs, weights, body composition, Strava tokens, photos and backups stay in `data/` on your server and are
  never committed (a CI guard blocks private files, private IPs, home paths and activity ids).
- One cookie only, the login session. It is strictly necessary, so there is no consent banner. No ads, analytics,
  external fonts or trackers.
- Integrations are opt-in: Open Food Facts receives only a barcode or search text; AI only gets the minimal context
  (never notes or Strava data); Strava answers with your workouts, and only title, sport, time, distance and kcal are
  kept, never the route or the start point. Disconnecting revokes the permission at Strava and deletes the tokens, and
  you choose whether the imported workouts go too. See [`INTEGRACIONES.md`](INTEGRACIONES.md).
- Export everything from Ajustes (`.db`, CSV, JSON). To erase everything, stop the app and delete `data/`.
- These are health data. Using the app for yourself at home is a personal activity; if you host it for other people,
  you answer for their data (in the EU, as controller under the GDPR).
- The installed web app keeps a read-only copy of the last data on your phone for offline use, plus the meals, weights
  and workouts waiting to be sent (each with a `client_id`, so a retry never creates a duplicate). Signing out clears both; "Cerrar sesión en todos los dispositivos" (Ajustes → Privacidad) also closes the other sessions.
- Nothing here is medical advice; bioimpedance values are trends, not daily truth.

## Security

Login with a token or user + scrypt password, server-side sessions with real logout, CSRF checks, rate-limited
login, strict input validation, security headers and a non-root, read-only container. Details:
[`docs/security.md`](docs/security.md) · report a vulnerability: [`SECURITY.md`](SECURITY.md).

## Development

```bash
python -m venv .venv && . .venv/bin/activate
pip install -r requirements.txt ruff
DPP_AUTH_TOKEN=dev python dpp_entrypoint.py     # http://localhost:8099
python -m unittest discover -s tests
```

CI runs lint, unit tests, the frontend and privacy guards, `pip-audit`, CodeQL and a real Docker smoke test.
Read [`CONTRIBUTING.md`](CONTRIBUTING.md) before a PR.

## Documentation

- [`CHANGELOG.md`](CHANGELOG.md) — every release
- [`docs/API.md`](docs/API.md) — HTTP API
- [`docs/security.md`](docs/security.md) — access control and container hardening
- [`INTEGRACIONES.md`](INTEGRACIONES.md) — Strava and other integrations

## Roadmap

What is still open (small, in no fixed order):

- Camera capture and a fully offline mode for logging at the supermarket.
- Finish the flat style on the last leftover screens (some boxes in Comidas, the top buttons in Ajustes, the Coach action buttons).
- Release notes on GitHub for each v0.9.x.
- Real-device pass on an iPhone with a notch and home indicator (the WebKit emulation cannot cover safe areas).

## License

[MIT](LICENSE) · Not a medical device and not medical advice.

## Data credits

Supermarket products in `dpp_catalog_es.json` come from [Open Food Facts](https://world.openfoodfacts.org), available under the [Open Database License](https://opendatacommons.org/licenses/odbl/1-0/).
