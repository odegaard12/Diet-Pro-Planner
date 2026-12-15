"""Private photos of recipes and foods: strict validation, EXIF stripped, auth, Open Food Facts host allow-list."""
from __future__ import annotations

import io
import unittest
from unittest import mock

import _env  # noqa: F401  (isolated data dir + auth token; must come first)
from PIL import Image

import dpp_entrypoint
import dpp_photos

legacy = dpp_entrypoint.legacy


def _jpeg(size=(1600, 1200), exif=True) -> bytes:
    img = Image.new("RGB", size, "orange")
    buf = io.BytesIO()
    if exif:
        ex = Image.Exif()
        ex[0x010F] = "SecretCam"  # Make
        ex[0x8825] = {1: "N", 2: (42.0, 0.0, 0.0)}  # GPS IFD
        img.save(buf, format="JPEG", exif=ex.tobytes())
    else:
        img.save(buf, format="JPEG")
    return buf.getvalue()


class PhotoTests(unittest.TestCase):
    def setUp(self) -> None:
        self.c = legacy.app.test_client()
        r = self.c.post("/api/templates", headers=_env.AUTH, json={"name": "Receta foto", "payload": {"items": []}})
        self.assertEqual(r.status_code, 200)
        self.tid = next(t["id"] for t in self.c.get("/api/state", headers=_env.AUTH).get_json()["templates"] if t["name"] == "Receta foto")
        self.url = f"/api/templates/{self.tid}/photo"
        dpp_photos.delete_photo("templates", self.tid)

    def up(self, data: bytes, headers=_env.AUTH, tid=None):
        return self.c.post(self.url if tid is None else f"/api/templates/{tid}/photo", headers=headers,
                           data={"photo": (io.BytesIO(data), "../../evil.php")}, content_type="multipart/form-data")

    def test_upload_resize_get_delete(self) -> None:
        self.assertEqual(self.c.get(self.url, headers=_env.AUTH).status_code, 404)
        self.assertEqual(self.up(_jpeg()).status_code, 200)
        r = self.c.get(self.url, headers=_env.AUTH)
        self.assertEqual(r.status_code, 200)
        self.assertIn("private", r.headers["Cache-Control"])
        self.assertTrue(r.headers.get("ETag"))
        img = Image.open(io.BytesIO(r.data))
        self.assertEqual(img.format, "JPEG")
        self.assertEqual(max(img.size), 1000)
        r2 = self.c.get(self.url, headers={**_env.AUTH, "If-None-Match": r.headers["ETag"]})
        self.assertEqual(r2.status_code, 304)
        state = self.c.get("/api/state", headers=_env.AUTH).get_json()
        self.assertTrue(next(t for t in state["templates"] if t["id"] == self.tid)["photo_v"])
        self.assertEqual(self.c.delete(self.url, headers=_env.AUTH).status_code, 200)
        self.assertEqual(self.c.get(self.url, headers=_env.AUTH).status_code, 404)
        self.assertEqual(self.c.delete(self.url, headers=_env.AUTH).status_code, 404)

    def test_exif_is_removed(self) -> None:
        src = _jpeg()
        self.assertTrue(len(Image.open(io.BytesIO(src)).getexif()) > 0)  # the fixture really has EXIF
        self.up(src)
        out = Image.open(io.BytesIO(self.c.get(self.url, headers=_env.AUTH).data))
        self.assertEqual(len(out.getexif()), 0)
        self.assertNotIn(b"SecretCam", out.fp.getvalue() if hasattr(out.fp, "getvalue") else b"")
        self.assertNotIn("exif", out.info)

    def test_rejects_non_image_and_oversize(self) -> None:
        self.assertEqual(self.up(b"<?php echo 1; ?>").status_code, 400)
        self.assertEqual(self.up(b"GIF89a" + b"0" * 100).status_code, 400)
        self.assertEqual(self.up(b"x" * (8 * 1024 * 1024 + 10)).status_code, 413)
        self.assertEqual(self.c.get(self.url, headers=_env.AUTH).status_code, 404)

    def test_unknown_template_and_missing_field(self) -> None:
        self.assertEqual(self.up(_jpeg(), tid=999999).status_code, 404)
        r = self.c.post(self.url, headers=_env.AUTH, data={}, content_type="multipart/form-data")
        self.assertEqual(r.status_code, 400)

    def test_requires_auth(self) -> None:
        self.assertEqual(self.up(_jpeg(), headers={}).status_code, 401)
        self.assertEqual(self.c.get(self.url).status_code, 401)
        self.assertEqual(self.c.delete(self.url).status_code, 401)
        self.assertEqual(self.c.get("/api/foods/1/photo").status_code, 401)

    def test_food_photo_404_without_photo(self) -> None:
        self.assertEqual(self.c.get("/api/foods/987654/photo", headers=_env.AUTH).status_code, 404)


class OffDownloadTests(unittest.TestCase):
    def test_host_allow_list(self) -> None:
        ok = dpp_photos.off_image_url_ok
        self.assertTrue(ok("https://images.openfoodfacts.org/images/products/1/front.jpg"))
        self.assertTrue(ok("https://static.openfoodfacts.org/x.jpg"))
        for bad in ("http://images.openfoodfacts.org/x.jpg", "https://evil.com/x.jpg", "https://images.openfoodfacts.org.evil.com/x.jpg",
                    "https://evil.com@images.openfoodfacts.org/x.jpg", "https://images.openfoodfacts.org:8443/x.jpg",
                    "https://world.openfoodfacts.org/x.jpg", "file:///etc/passwd", "", None, 5):
            self.assertFalse(ok(bad), bad)

    def test_bad_host_never_touches_network(self) -> None:
        with mock.patch("dpp_photos.requests.get") as get:
            self.assertFalse(dpp_photos.save_off_image("https://169.254.169.254/latest", 1))
            get.assert_not_called()

    def test_redirects_are_not_followed_and_failure_is_silent(self) -> None:
        resp = mock.MagicMock()
        resp.__enter__.return_value = resp
        resp.status_code = 302
        with mock.patch("dpp_photos.requests.get", return_value=resp) as get:
            self.assertFalse(dpp_photos.save_off_image("https://images.openfoodfacts.org/x.jpg", 4242))
            self.assertIs(get.call_args.kwargs["allow_redirects"], False)
        with mock.patch("dpp_photos.requests.get", side_effect=dpp_photos.requests.ConnectionError()):
            self.assertFalse(dpp_photos.save_off_image("https://images.openfoodfacts.org/x.jpg", 4242))

    def test_valid_download_is_stored_clean_and_food_saved_even_if_it_fails(self) -> None:
        resp = mock.MagicMock()
        resp.__enter__.return_value = resp
        resp.status_code = 200
        resp.raw.read.return_value = _jpeg((300, 200))
        with mock.patch("dpp_photos.requests.get", return_value=resp):
            self.assertTrue(dpp_photos.save_off_image("https://images.openfoodfacts.org/x.jpg", 4243))
        self.assertEqual(len(Image.open(dpp_photos.photo_path("foods", 4243)).getexif()), 0)
        dpp_photos.delete_photo("foods", 4243)
        c = legacy.app.test_client()
        with mock.patch("dpp_photos.requests.get", side_effect=dpp_photos.requests.Timeout()):
            r = c.post("/api/foods", headers=_env.AUTH, json={"name": "Yogur OFF test", "kcal": 60, "image_url": "https://images.openfoodfacts.org/x.jpg"})
        self.assertEqual(r.status_code, 200)
        fid = r.get_json()["id"]
        self.assertEqual(c.get(f"/api/foods/{fid}/photo", headers=_env.AUTH).status_code, 404)


if __name__ == "__main__":
    unittest.main()


class FillPhotosTests(unittest.TestCase):
    """The bulk filler only fetches foods with a barcode and no photo, and writes nothing in a dry run."""

    def test_dry_run_downloads_nothing_and_apply_saves_only_missing(self):
        import dpp_fill_photos
        with legacy.dpp_db.connect() as db:
            db.execute("INSERT INTO foods(name,brand,kcal,protein,carbs,fat,sugar,salt,typical_g,purchased,source_note,notes,barcode) "
                       "VALUES('Prueba foto bulk','',1,0,0,0,0,0,100,0,'t','','8412345678905')")
            fid = db.execute("SELECT id FROM foods WHERE barcode='8412345678905'").fetchone()[0]
        with mock.patch.object(dpp_fill_photos.lookup, "_get") as get, mock.patch.object(dpp_fill_photos.dpp_photos, "save_off_image") as save:
            dpp_fill_photos.run(apply=False, limit=5)
            get.assert_not_called(); save.assert_not_called()
            get.return_value = {"product": {"image_front_small_url": "https://images.openfoodfacts.org/x.jpg"}}
            save.return_value = True
            with mock.patch.object(dpp_fill_photos.lookup, "enabled", return_value=True), mock.patch.object(dpp_fill_photos.time, "sleep"):
                dpp_fill_photos.run(apply=True, limit=1000)
            self.assertIn(fid, [c.args[1] for c in save.call_args_list])
