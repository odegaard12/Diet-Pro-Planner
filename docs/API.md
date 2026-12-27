# API

All `/api/*` routes require authentication except `/api/auth/login`, `/api/auth/logout`, `/api/auth/status`
(`{mode, authenticated}`) and the Strava OAuth callback.

### Core

- `GET /health`
- `GET /api/state` (last 300 meals and weigh-ins; `?all=1` for the whole history)
- `POST /api/meals` · `PUT /api/meals/<id>` · `POST /api/meals/<id>/duplicate` · `DELETE /api/meals/<id>`
- `POST /api/foods` · `DELETE /api/foods/<id>`
- `POST /api/weights` · `PUT /api/weights/<id>` · `DELETE /api/weights/<id>`
- `POST /api/workouts` · `DELETE /api/workouts/<id>`
- `DELETE /api/meals/<id>`, `/api/workouts/<id>` and `/api/weights/<id>` answer with `undo`, a token that `POST /api/undo` (`{"token": "…"}`) accepts for 10 minutes to bring the record back as it was.
- `POST /api/week-menu` — weekly menu and shopping list; send only what changed: `{"days": {"2027-01-04": {"lunch": {"t": 12, "x": 1.25}, "dinner": null}}, "done": {"Tomate": true}, "extra": {"Hielo": false}}` (`t` = template id, `x` = portion; slots `breakfast`, `lunch`, `snack`, `dinner`; `null`/`false` removes). Read it in `week_menu` of `GET /api/state`. Days older than 14 days and ticks older than 6 are dropped.

`POST /api/meals`, `/api/weights` and `/api/workouts` accept an optional `client_id` (text, up to 64 characters). Sending
the same `client_id` again returns the record already stored instead of creating another one; the offline queue relies on it.

### Goals and progress

- `GET /api/profile` · `PUT /api/profile`
- `GET /api/analytics/overview?days=60`
- `GET /api/analytics/tdee`

### Data

- `GET /api/backup` · `POST /api/backup` · `GET /api/backup/download`
- `GET /api/export/meals.csv` · `weights.csv` · `workouts.csv`
- `GET /api/export` *(JSON)*
- Photos (private, one JPEG per item, re-encoded without EXIF, max 1000 px): `POST /api/templates/<id>/photo` (multipart `photo`, ≤ 8 MB) · `GET /api/templates/<id>/photo` (`Cache-Control: private, no-cache` + ETag) · `DELETE /api/templates/<id>/photo` · `GET /api/foods/<id>/photo` (404 without photo). `/api/state` adds `photo_v` (mtime, 0 = none) to templates and foods. Foods saved with `image_url` from Open Food Facts (`images|static.openfoodfacts.org`, https only, no redirects, ≤ 3 MB) get their picture downloaded once. Stored in `data/photos/`, which is **not** part of the SQLite backups (copy that folder yourself).
- `GET /api/data-audit` — read-only data review: `{summary: {error, warn, info}, findings: [{id, level, title, detail, count, items[≤5], fix}]}` (typos in weights and portions, foods whose macros do not add up, templates with missing foods, old or missing backups). It never changes data.

### Food database and AI

- `GET /api/foods/barcode/<code>`
- `GET /api/foods/search-online?q=...`
- `GET /api/ai/status` · `POST /api/ai/coach` · `POST /api/ai/label`

### Food Intelligence and Smart Coach

- `GET /api/food-intel/day`
- `GET /api/smart-coach/day`
- `POST /api/smart-coach/alternative`
- `POST /api/smart-coach/unavailable`

### Pantry

- `GET /api/pantry`
- `POST /api/pantry`
- `GET /api/pantry/v2`
- `POST /api/pantry/v2`

### Activity planning

- `GET /api/activity-plan`
- `POST /api/activity-plan`
- `PUT /api/activity-plan/<id>`
- `DELETE /api/activity-plan/<id>`

### Body composition

- `GET /api/body-snapshot/latest`
- `GET /api/body-trends?days=45`

### Strava

- `GET /api/strava/status`
- `POST /api/strava/preview`
- `POST /api/strava/import`
- `GET /api/strava/auto-status`
- `POST /api/strava/auto-config`
- `POST /api/strava/auto-run`
- `GET /api/integrations/strava/config`
- `POST /api/integrations/strava/config`
- `GET /api/integrations/strava/diagnostics`
- `POST /api/integrations/strava/test`
- `POST /api/integrations/strava/disconnect`
