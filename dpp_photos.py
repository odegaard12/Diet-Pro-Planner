"""Private photos for recipes (templates) and foods: one re-encoded JPEG per item in data/photos/.

Every image is decoded and re-saved as a brand new JPEG, so EXIF (GPS, camera, dates) never survives.
File names are built from the numeric id only, never from anything the client sends.
"""

from __future__ import annotations

import io
import os
import re
import threading
from pathlib import Path
from urllib.parse import urlsplit

import requests
from flask import Response, request
from PIL import Image, ImageOps
from urllib3.exceptions import HTTPError

import dpp_config as config
import dpp_db
from dpp_validate import ApiError

MAX_UPLOAD_BYTES = 8 * 1024 * 1024
MAX_OFF_BYTES = 3 * 1024 * 1024
MAX_SIDE = 1000
MAX_PIXELS = 50_000_000
_DECODING = threading.Lock()  # one big photo at a time: several at once do not fit in the memory of the container
ALLOWED_FORMATS = {"JPEG", "PNG", "WEBP", "MPO"}
OFF_HOSTS = {"images.openfoodfacts.org", "static.openfoodfacts.org"}
KINDS = {"templates": "templates", "foods": "foods"}


def photo_dir(kind: str) -> Path:
    return config.DATA_DIR / "photos" / kind


def photo_path(kind: str, item_id: int) -> Path:
    return photo_dir(kind) / f"{int(item_id)}.jpg"


def to_clean_jpeg(raw: bytes, max_side: int = MAX_SIDE, quality: int = 80) -> bytes:
    """Decode ``raw`` as a real image and return a new JPEG (<= max_side px, no metadata)."""
    try:
        with Image.open(io.BytesIO(raw)) as probe:
            fmt = probe.format
            if fmt not in ALLOWED_FORMATS or probe.width * probe.height > MAX_PIXELS:
                raise ValueError("unsupported")
            probe.verify()
        with _DECODING, Image.open(io.BytesIO(raw)) as img:
            if img.mode not in ("RGB", "RGBA", "LA", "L", "CMYK"):
                img = img.convert("RGBA" if img.mode in ("P", "PA") else "RGB")
            img.thumbnail((max_side, max_side))  # first: every later step works on the small one
            img = ImageOps.exif_transpose(img)
            if img.mode in ("RGBA", "LA"):
                img = img.convert("RGBA")
                flat = Image.new("RGB", img.size, "white")
                flat.paste(img, mask=img.getchannel("A"))
                img = flat
            else:
                img = img.convert("RGB")
            out = io.BytesIO()
            img.save(out, format="JPEG", quality=quality, optimize=True)  # no exif= argument: nothing is carried over
            return out.getvalue()
    except (Image.DecompressionBombError, Image.DecompressionBombWarning):
        raise ApiError("Imagen demasiado grande; reduce la resolución de la foto", 413) from None
    except Exception:
        raise ApiError("El archivo no es una imagen válida") from None


def write_photo(kind: str, item_id: int, data: bytes) -> None:
    path = photo_path(kind, item_id)
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".tmp")
    tmp.write_bytes(data)
    tmp.replace(path)


def read_photo(kind: str, item_id: int) -> bytes | None:
    try:
        return photo_path(kind, item_id).read_bytes()
    except OSError:
        return None


def delete_photo(kind: str, item_id: int) -> bool:
    try:
        photo_path(kind, item_id).unlink()
        return True
    except OSError:
        return False


def versions(kind: str) -> dict[int, int]:
    """{id: mtime-seconds} of the stored photos, used to tell the UI which items have one."""
    out: dict[int, int] = {}
    try:
        for entry in os.scandir(photo_dir(kind)):
            m = re.fullmatch(r"(\d+)\.jpg", entry.name)
            if m:
                out[int(m.group(1))] = int(entry.stat().st_mtime)
    except OSError:
        pass
    return out


def off_image_url_ok(url: object) -> bool:
    if not isinstance(url, str) or len(url) > 300:
        return False
    parts = urlsplit(url)
    try:
        port = parts.port
    except ValueError:
        return False
    return (parts.scheme == "https" and parts.hostname in OFF_HOSTS and port is None
            and not parts.username and not parts.password)


def save_off_image(url: object, food_id: int) -> bool:
    """Download an Open Food Facts product image once; any failure just means "no photo"."""
    if not off_image_url_ok(url):
        return False
    try:
        # allow_redirects=False: a redirect to another host must never be followed (SSRF).
        with requests.get(url, headers={"User-Agent": "DietProPlanner"}, timeout=(4, 8),
                          stream=True, allow_redirects=False) as resp:
            if resp.status_code != 200:
                return False
            raw = resp.raw.read(MAX_OFF_BYTES + 1, decode_content=True)
        if not raw or len(raw) > MAX_OFF_BYTES:
            return False
        write_photo("foods", food_id, to_clean_jpeg(raw))
        return True
    except (requests.RequestException, HTTPError, ApiError, OSError):  # raw.read() raises urllib3's own errors
        return False


def _serve(kind: str, item_id: int):
    path = photo_path(kind, item_id)
    if not path.is_file():
        raise ApiError("Sin foto", 404)
    resp = Response(path.read_bytes(), mimetype="image/jpeg")  # bytes, not send_file: no open handle (Windows can't delete it)
    resp.add_etag()
    resp.make_conditional(request)
    resp.headers["Cache-Control"] = "private, no-cache"  # revalidated through the ETag, never shared
    resp.dpp_private_photo = True  # tells dpp_security not to overwrite Cache-Control with no-store
    return resp


def _template_exists(item_id: int) -> bool:
    with dpp_db.connect() as db:
        return db.execute("SELECT 1 FROM templates WHERE id=?", (item_id,)).fetchone() is not None


def register_photo_routes(app) -> None:
    @app.post("/api/templates/<int:item_id>/photo")
    def template_photo_upload(item_id: int):
        file = request.files.get("photo")
        if file is None:
            raise ApiError("Falta archivo photo")
        raw = file.stream.read(MAX_UPLOAD_BYTES + 1)
        if len(raw) > MAX_UPLOAD_BYTES:
            raise ApiError("La foto supera 8 MB", 413)
        if not _template_exists(item_id):
            raise ApiError("Receta no encontrada", 404)
        write_photo("templates", item_id, to_clean_jpeg(raw))
        return {"ok": True, "photo_v": versions("templates").get(item_id, 1)}

    @app.get("/api/templates/<int:item_id>/photo")
    def template_photo_get(item_id: int):
        return _serve("templates", item_id)

    @app.delete("/api/templates/<int:item_id>/photo")
    def template_photo_delete(item_id: int):
        if not delete_photo("templates", item_id):
            raise ApiError("Sin foto", 404)
        return {"ok": True}

    @app.get("/api/foods/<int:item_id>/photo")
    def food_photo_get(item_id: int):
        return _serve("foods", item_id)
