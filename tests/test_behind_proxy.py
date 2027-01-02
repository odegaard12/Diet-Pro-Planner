"""The real server (waitress), not the Flask test client: who is calling when there is a proxy in front."""
from __future__ import annotations

import http.client
import os
import socket
import subprocess
import sys
import tempfile
import time
import unittest

import _env


class BehindProxyTests(unittest.TestCase):
    def setUp(self) -> None:
        with socket.socket() as probe:
            probe.bind(("127.0.0.1", 0))
            self.port = probe.getsockname()[1]
        self.data = tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
        self.addCleanup(self.data.cleanup)
        env = dict(os.environ, DPP_DATA_DIR=self.data.name, DPP_TRUSTED_PROXIES="127.0.0.1", HOST="127.0.0.1", PORT=str(self.port), DPP_SERVER="waitress")
        server = subprocess.Popen([sys.executable, "-B", "dpp_entrypoint.py"], cwd=_env.ROOT, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        self.addCleanup(server.wait)
        self.addCleanup(server.terminate)
        for _ in range(300):
            try:
                socket.create_connection(("127.0.0.1", self.port), 1).close()
                return
            except OSError:
                time.sleep(0.1)
        self.fail("the server did not start")

    def ask(self, method: str, path: str, visitor: str, token: str = "test-token") -> int:
        connection = http.client.HTTPConnection("127.0.0.1", self.port, timeout=20)
        connection.request(method, path, headers={"Authorization": f"Bearer {token}", "X-Forwarded-For": visitor})
        status = connection.getresponse().status
        connection.close()
        return status

    def test_the_visitor_is_not_the_proxy(self) -> None:
        self.assertEqual(self.ask("POST", "/api/backup", "8.8.8.8"), 403)  # only from home
        self.assertEqual(self.ask("POST", "/api/backup", "192.168.1.2"), 200)
        for _ in range(12):
            last = self.ask("GET", "/api/profile", "8.8.8.8", "wrong")
        self.assertEqual(last, 429)
        self.assertEqual(self.ask("GET", "/api/profile", "9.9.9.9"), 200)  # nobody locks out the others


if __name__ == "__main__":
    unittest.main()
