"""Legacy Strava helpers: token/OAuth-state files, kcal estimate, activity fetching and auto-sync.

Extracted from app.py without behaviour changes (the routes stay in app.py and are overridden by dpp_strava_v018).
It must not import ``app``: DB access goes through dpp_db and paths through dpp_config.
"""
from __future__ import annotations

import hmac
import json
import os
import secrets
import threading
import time
from datetime import datetime
from pathlib import Path
from typing import Any

import requests

import dpp_config as config
import dpp_profile
import dpp_validate as v
from dpp_state import con

DATA = config.DATA_DIR



# -----------------------------
# Strava integration (optional)
# -----------------------------
STRAVA_TOKEN_FILE = DATA / "strava_tokens.json"
STRAVA_STATE_FILE = DATA / "strava_oauth_state.txt"


def strava_config() -> dict[str, str]:
    """Client ID and callback saved from the UI win over .env; the secret only ever comes from .env."""
    local: dict[str, Any] = {}
    try:
        saved = json.loads((DATA / "integrations.json").read_text(encoding="utf-8")).get("strava")
        local = saved if isinstance(saved, dict) else {}
    except (OSError, ValueError, AttributeError):
        pass
    return {
        "client_id": str(local.get("client_id") or os.environ.get("STRAVA_CLIENT_ID", "")).strip(),
        "client_secret": os.environ.get("STRAVA_CLIENT_SECRET", "").strip(),
        "redirect_uri": str(local.get("redirect_uri") or os.environ.get("STRAVA_REDIRECT_URI", "")).strip(),
    }


def strava_configured() -> bool:
    cfg = strava_config()
    return bool(cfg["client_id"] and cfg["client_secret"] and cfg["redirect_uri"])


def read_strava_tokens() -> dict[str, Any] | None:
    if not STRAVA_TOKEN_FILE.exists():
        return None
    try:
        return json.loads(STRAVA_TOKEN_FILE.read_text(encoding="utf-8"))
    except Exception:
        return None


def write_private_text(path: Path, text: str) -> None:
    """Atomic write of a secret file created with mode 600 (never world-readable, not even briefly)."""
    tmp = path.with_name(f".{path.name}.{secrets.token_hex(4)}.tmp")
    fd = os.open(str(tmp), os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as handle:
            handle.write(text)
        os.replace(tmp, path)
    finally:
        tmp.unlink(missing_ok=True)
    try:
        path.chmod(0o600)
    except OSError:
        pass


def write_strava_tokens(tokens: dict[str, Any]) -> None:
    write_private_text(STRAVA_TOKEN_FILE, json.dumps(tokens, ensure_ascii=False, indent=2))


def estimate_strava_kcal(activity_type: str, minutes: float) -> float:
    # Estimación simple si Strava no devuelve calorías: MET x peso corporal actual.
    mets = {
        "Walk": 3.5,
        "Hike": 5.3,
        "Run": 8.5,
        "Ride": 6.5,
        "VirtualRide": 6.0,
        "Workout": 6.0,
        "WeightTraining": 4.8,
        "HIIT": 8.0,
    }
    met = mets.get(activity_type, 5.5)
    return dpp_profile.estimate_met_kcal(met, minutes)


def refresh_strava_if_needed(tokens: dict[str, Any]) -> dict[str, Any]:
    cfg = strava_config()
    if int(tokens.get("expires_at") or 0) > int(time.time()) + 120:
        return tokens
    r = requests.post(
        "https://www.strava.com/oauth/token",
        data={
            "client_id": cfg["client_id"],
            "client_secret": cfg["client_secret"],
            "grant_type": "refresh_token",
            "refresh_token": tokens.get("refresh_token"),
        },
        timeout=20,
    )
    r.raise_for_status()
    new_tokens = r.json()
    write_strava_tokens(new_tokens)
    return new_tokens


STRAVA_STATE_TTL_SECONDS = 30 * 60


def issue_strava_oauth_state() -> str:
    """Reuse a recent state so several open tabs share one valid connect link."""
    try:
        if STRAVA_STATE_FILE.exists() and time.time() - STRAVA_STATE_FILE.stat().st_mtime < STRAVA_STATE_TTL_SECONDS / 2:
            current = STRAVA_STATE_FILE.read_text(encoding="utf-8").strip()
            if len(current) >= 24:
                return current
    except OSError:
        pass
    state = secrets.token_urlsafe(24)
    write_private_text(STRAVA_STATE_FILE, state)
    return state


def consume_strava_oauth_state(received: str) -> bool:
    """One-time, constant-time, expiring check (rejects callbacks without a pending state)."""
    try:
        if not STRAVA_STATE_FILE.exists():
            return False
        expected = STRAVA_STATE_FILE.read_text(encoding="utf-8").strip()
        fresh = time.time() - STRAVA_STATE_FILE.stat().st_mtime < STRAVA_STATE_TTL_SECONDS
    except OSError:
        return False
    ok = bool(expected) and fresh and hmac.compare_digest(str(received or ""), expected)
    if ok:
        STRAVA_STATE_FILE.unlink(missing_ok=True)
    return ok


def _epoch_from_date(value: str, end: bool = False) -> int:
    if not value:
        return 0
    dt = datetime.strptime(value, "%Y-%m-%d")
    if end:
        dt = dt.replace(hour=23, minute=59, second=59)
    return int(dt.timestamp())



def _strava_card(a: dict[str, Any]) -> dict[str, Any]:
    start = a.get("start_date_local") or a.get("start_date") or ""
    sid = str(a.get("id") or "")
    sport = a.get("sport_type") or a.get("type") or "Strava"
    typ = a.get("type") or sport
    title = a.get("name") or sport
    minutes = round(float(a.get("moving_time") or a.get("elapsed_time") or 0) / 60, 1)
    km = round(float(a.get("distance") or 0) / 1000, 2)

    kcal = 0.0
    for key in ("calories", "calorie", "kcal"):
        try:
            val = a.get(key)
            if val is not None and float(val) > 0:
                kcal = float(val)
                break
        except Exception:
            pass
    if kcal <= 0 and minutes:
        kcal = estimate_strava_kcal(typ, minutes)

    return {
        "id": sid,
        "date": start[:10],
        "time": start[11:16] if len(start) >= 16 else "12:00",
        "title": title,
        "type": typ,
        "sport_type": sport,
        "minutes": minutes,
        "distance_km": km,
        "kcal": round(kcal, 1),
        "url": f"https://www.strava.com/activities/{sid}" if sid else "",
    }


# V004_STRAVA_AUTO_SYNC

STRAVA_AUTO_FILE = DATA / "strava_auto_sync.json"
STRAVA_AUTO_THREAD_STARTED = False


def _auto_now_label() -> str:
    return datetime.now().strftime("%Y-%m-%d %H:%M")


def read_strava_auto_config() -> dict[str, Any]:
    base = {
        "enabled": False,
        "interval_minutes": 30,
        "after_date": "",
        "last_sync_at": "",
        "last_success_at": "",
        "last_message": "Aún no sincronizado automáticamente",
        "last_result": {},
        "_last_run_ts": 0,
    }
    if not STRAVA_AUTO_FILE.exists():
        return base
    try:
        data = json.loads(STRAVA_AUTO_FILE.read_text(encoding="utf-8"))
        if isinstance(data, dict):
            base.update(data)
    except Exception:
        pass
    return base


def write_strava_auto_config(cfg: dict[str, Any]) -> None:
    write_private_text(STRAVA_AUTO_FILE, json.dumps(cfg, ensure_ascii=False, indent=2))


def _latest_strava_import_date() -> str:
    try:
        with con() as db:
            row = db.execute(
                """
                SELECT date FROM workouts
                WHERE notes LIKE 'Strava ·%id=%'
                ORDER BY date DESC, time DESC, id DESC
                LIMIT 1
                """
            ).fetchone()
        return row["date"] if row else ""
    except Exception:
        return ""


STRAVA_IGNORED_FILE = DATA / "strava_ignored_ids.json"
_IGNORED_LOCK = threading.Lock()


def read_ignored_ids() -> set[str]:
    try:
        value = json.loads(STRAVA_IGNORED_FILE.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return set()
    if isinstance(value, dict):
        value = value.get("ids", [])
    return {str(item).strip() for item in value if str(item).strip()} if isinstance(value, list) else set()


def ignore_strava_ids(ids: list[str]) -> None:
    """Deleted here = never imported again by the automatic sync."""
    if ids:
        with _IGNORED_LOCK:
            write_private_text(STRAVA_IGNORED_FILE, json.dumps(sorted(read_ignored_ids() | set(ids))))


def unignore_strava_ids(ids: list[str]) -> None:
    if ids:
        with _IGNORED_LOCK:
            write_private_text(STRAVA_IGNORED_FILE, json.dumps(sorted(read_ignored_ids() - set(ids))))


_auto_runner = None


def set_strava_auto_runner(runner) -> None:
    """The importer lives in dpp_strava_v018; the background loop and the button must use the same one."""
    global _auto_runner
    _auto_runner = runner


def run_strava_auto_sync(force: bool = False) -> dict[str, Any]:
    if _auto_runner is None:
        return {"ok": False, "error": "Sincronización de Strava no disponible"}
    return _auto_runner(force=force)


def _strava_auto_loop() -> None:
    while True:
        try:
            cfg = read_strava_auto_config()
            if cfg.get("enabled"):
                interval = max(5, int(cfg.get("interval_minutes") or 30)) * 60
                last = int(cfg.get("_last_run_ts") or 0)
                if time.time() - last >= interval:
                    run_strava_auto_sync(force=True)
        except Exception as exc:
            try:
                cfg = read_strava_auto_config()
                cfg["last_sync_at"] = _auto_now_label()
                cfg["last_message"] = f"Error en auto-sync: {v.public_error(exc)}"
                write_strava_auto_config(cfg)
            except Exception:
                pass
        time.sleep(60)


def start_strava_auto_thread() -> None:
    global STRAVA_AUTO_THREAD_STARTED
    if STRAVA_AUTO_THREAD_STARTED:
        return
    STRAVA_AUTO_THREAD_STARTED = True
    t = threading.Thread(target=_strava_auto_loop, name="strava-auto-sync", daemon=True)
    t.start()
