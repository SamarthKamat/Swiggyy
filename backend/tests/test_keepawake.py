"""The keep-awake thread (keepawake.py): which hours it pings, when it stays off, and that it calls /api/health."""
import http.server
import threading
import time

import pytest

from campusrun import keepawake


def test_parse_hours():
    assert keepawake.parse_hours("1-19") == set(range(1, 20))
    assert keepawake.parse_hours("22-3") == {22, 23, 0, 1, 2, 3}
    assert keepawake.parse_hours("0-5,18-23") == set(range(6)) | set(range(18, 24))
    assert keepawake.parse_hours("7") == {7}
    assert keepawake.parse_hours("") == set(range(24))
    with pytest.raises(ValueError):
        keepawake.parse_hours("5-24")


def test_off_without_a_public_url(monkeypatch):
    monkeypatch.delenv("RENDER_EXTERNAL_URL", raising=False)
    monkeypatch.delenv("CAMPUSRUN_KEEP_AWAKE_URL", raising=False)
    assert keepawake.start() is None


def test_off_switch(monkeypatch):
    monkeypatch.setenv("CAMPUSRUN_KEEP_AWAKE", "0")
    assert keepawake.start(url="http://127.0.0.1:9") is None


def test_pings_the_health_check(monkeypatch):
    hits = []

    class Handler(http.server.BaseHTTPRequestHandler):
        def do_GET(self):
            hits.append((self.path, self.headers.get("User-Agent")))
            self.send_response(200)
            self.end_headers()
            self.wfile.write(b'{"ok":true}')

        def log_message(self, *args):
            pass

    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    monkeypatch.delenv("CAMPUSRUN_KEEP_AWAKE", raising=False)
    monkeypatch.setenv("NO_PROXY", "127.0.0.1,localhost")
    monkeypatch.setenv("no_proxy", "127.0.0.1,localhost")
    monkeypatch.setattr(keepawake, "_thread", None)
    t = keepawake.start(url=f"http://127.0.0.1:{server.server_address[1]}/", hours="0-23", interval=0.05)
    try:
        assert t is not None
        assert keepawake.start(url="http://127.0.0.1:9", hours="0-23") is None   # once per process
        deadline = time.time() + 5
        while not hits and time.time() < deadline:
            time.sleep(0.02)
        assert hits and hits[0] == ("/api/health", "campusrun-keep-awake")
    finally:
        t.stop.set()
        server.shutdown()
