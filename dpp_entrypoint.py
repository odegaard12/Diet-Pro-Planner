from __future__ import annotations

import os
import signal
import sys

import app as legacy
import dpp_activity_plan_v020 as activity_plan_v020
import dpp_db
import dpp_pantry_v019 as pantry_v019
from dpp_ai import register_ai_routes
from dpp_analytics import register_analytics_routes
from dpp_data_api import register_data_routes
from dpp_data_audit import register_data_audit_routes
from dpp_food_lookup import register_food_lookup_routes
from dpp_pantry_v019_policy import apply_pantry_v019_policy
from dpp_photos import register_photo_routes
from dpp_profile import register_profile_routes
from dpp_undo import register_undo_routes
from dpp_week_menu import register_week_menu_routes
from dpp_security import register_security
from dpp_strava_v018 import register_strava_v018
from dpp_validate import register_error_handlers


apply_pantry_v019_policy(pantry_v019)
register_strava_v018(legacy.app, legacy)
pantry_v019.register_pantry_v019(legacy.app, legacy)
activity_plan_v020.register_activity_plan_v020(legacy.app, legacy)
register_profile_routes(legacy.app)
register_week_menu_routes(legacy.app)
register_undo_routes(legacy.app)
register_analytics_routes(legacy.app)
register_data_routes(legacy.app)
register_data_audit_routes(legacy.app)
register_ai_routes(legacy.app)
register_food_lookup_routes(legacy.app)
register_photo_routes(legacy.app)
register_error_handlers(legacy.app)
register_security(legacy.app)

app = legacy.app


@app.get("/sw.js")
def service_worker():
    """Offline shell. Served from the root so it controls "/", with the version in its cache name
    so every deploy replaces the cached UI (public on purpose: it contains no data)."""
    from flask import Response
    body = (legacy.config.BASE_DIR / "static" / "sw.js").read_text(encoding="utf-8")
    resp = Response(body.replace("__DPP_VERSION__", legacy.config.VERSION), mimetype="text/javascript")
    resp.headers["Cache-Control"] = "no-cache"
    resp.headers["Service-Worker-Allowed"] = "/"
    return resp


def start_background_jobs() -> None:
    try:
        legacy.start_strava_auto_thread()
    except Exception as exc:
        print(f"[DPP] Strava auto-sync thread not started: {exc}")
    try:
        dpp_db.start_backup_thread()
    except Exception as exc:
        print(f"[DPP] daily backup thread not started: {exc}")


if os.environ.get("DPP_DISABLE_BACKGROUND_JOBS") != "1":
    start_background_jobs()


def make_tls_server(host: str, port: int, cert: str, key: str | None):
    """The TLS handshake runs in each connection's own thread and with a timeout: with Werkzeug's
    ``ssl_context`` it runs in the accept loop, where one silent client blocks everybody else."""
    import ssl
    from werkzeug.serving import ThreadedWSGIServer

    context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    context.load_cert_chain(cert, key)

    class TLSServer(ThreadedWSGIServer):
        def finish_request(self, request, client_address):
            request.settimeout(20)
            try:
                secure = context.wrap_socket(request, server_side=True)
            except OSError:  # includes ssl.SSLError and timeouts: not a browser, or it gave up
                return
            try:
                super().finish_request(secure, client_address)
            finally:
                secure.close()

    server = TLSServer(host, port, legacy.app)
    server.ssl_context = context  # only read by Werkzeug to report wsgi.url_scheme = https
    return server


def serve() -> None:
    host = os.environ.get("HOST", "0.0.0.0")
    port = int(os.environ.get("PORT", "8099"))
    cert = os.environ.get("DPP_TLS_CERT")
    if cert:
        # HTTPS on a second port so phones activate the service worker (offline app) on the home network.
        # ponytail: Werkzeug's threaded server, fine for one household; a TLS proxy if it ever serves more.
        import threading

        tls_port = int(os.environ.get("DPP_TLS_PORT", "8443"))
        tls = make_tls_server(host, tls_port, cert, os.environ.get("DPP_TLS_KEY"))
        threading.Thread(target=tls.serve_forever, daemon=True).start()
        print(f"[DPP] also on https://{host}:{tls_port}")
    if os.environ.get("DPP_SERVER", "waitress") != "flask":
        try:
            from waitress import serve as waitress_serve
        except ImportError:
            waitress_serve = None
        if waitress_serve:
            print(f"[DPP] {legacy.config.APP_NAME} {legacy.config.VERSION} on http://{host}:{port} (waitress)")
            waitress_serve(legacy.app, host=host, port=port, threads=int(os.environ.get("DPP_THREADS", "8")),
                           # waitress reads the whole body before the app can say no; its own default is 1 GB
                           max_request_body_size=legacy.app.config["MAX_CONTENT_LENGTH"] + 1024 * 1024,
                           # its default drops X-Forwarded-For before the app can read it: behind a proxy everybody
                           # was the proxy. dpp_security only believes it from DPP_TRUSTED_PROXIES.
                           clear_untrusted_proxy_headers=False)
            return
    legacy.app.run(host=host, port=port, threaded=True, debug=False)


if __name__ == "__main__":
    # As PID 1 of the container Python gets no default action for SIGTERM: every stop waited 10 s and ended in a kill.
    signal.signal(signal.SIGTERM, lambda *_: sys.exit(0))
    serve()
