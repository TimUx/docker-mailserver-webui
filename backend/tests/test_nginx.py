"""Static checks plus, where nginx is installed, a real start with an unresolvable host.

docker/smoke-test.sh checks the same end to end against the built image.
"""
import os
import re
import shutil
import socket
import subprocess
import threading
import time
import urllib.error
import urllib.request
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

import pytest

TEMPLATE = (Path(__file__).parents[2] / "infra/nginx/default.conf.template").read_text()
RSPAMD = re.search(r"location /rspamd-ui/ \{(.*?)\n  \}", TEMPLATE, re.DOTALL).group(1)


def test_host_is_resolved_at_request_time():
    assert "resolver 127.0.0.11" in RSPAMD
    assert re.search(r"proxy_pass http://\$rspamd_upstream;", RSPAMD)
    assert "rewrite ^/rspamd-ui/(.*) /$1 break;" in RSPAMD
    # the host itself may appear nowhere but in the variable assignment
    assert TEMPLATE.count("${RSPAMD_WEB_HOST}") == 1
    assert 'set $rspamd_upstream "${RSPAMD_WEB_HOST}";' in RSPAMD


@pytest.mark.parametrize("header", ["Host", "X-Real-IP", "X-Forwarded-For", "X-Forwarded-Proto"])
def test_forwarding_headers(header):
    assert re.search(rf"proxy_set_header {header} \S+;", RSPAMD)


def test_rspamd_requires_a_session():
    assert "auth_request /internal/session;" in RSPAMD
    session = re.search(r"location = /internal/session \{(.*?)\n  \}", TEMPLATE, re.DOTALL).group(1)
    assert "internal;" in session
    assert "proxy_pass http://127.0.0.1:8000/api/auth/me;" in session


class Backend(BaseHTTPRequestHandler):
    """Stand-in for the WebUI backend: knows one session."""

    def do_GET(self):
        self.send_response(200 if self.headers.get("Cookie") == "dms_session=valid" else 401)
        self.end_headers()

    def log_message(self, *_):
        pass


def _get(url, cookie=""):
    request = urllib.request.Request(url, headers={"Cookie": cookie} if cookie else {})
    try:
        with urllib.request.urlopen(request, timeout=10) as response:
            return response.status
    except urllib.error.HTTPError as exc:
        return exc.code


@pytest.mark.skipif(not shutil.which("nginx"), reason="nginx not installed, covered by docker/smoke-test.sh")
def test_nginx_starts_with_unresolvable_host(tmp_path):
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    backend = HTTPServer(("127.0.0.1", 0), Backend)
    threading.Thread(target=backend.serve_forever, daemon=True).start()
    (tmp_path / "index.html").write_text("ok")
    server = (
        TEMPLATE.replace("${RSPAMD_WEB_HOST}", "does-not-exist.invalid:11334")
        .replace("127.0.0.1:8000", f"127.0.0.1:{backend.server_port}")
        .replace("listen 80;", f"listen 127.0.0.1:{port};")
        .replace("/usr/share/nginx/html", str(tmp_path))
        .replace("resolver 127.0.0.11", "resolver 127.0.0.1:1")
        .replace("resolver_timeout 5s", "resolver_timeout 1s")
    )
    temp = "\n".join(f"{m}_temp_path {tmp_path}/{m};" for m in ("proxy", "client_body", "fastcgi", "uwsgi", "scgi"))
    conf = tmp_path / "nginx.conf"
    conf.write_text(
        ("user root; " if os.geteuid() == 0 else "")  # workers must be able to read tmp_path
        + f"daemon off; pid {tmp_path}/pid; error_log stderr; events {{}}\n"
        f"http {{ access_log off; {temp}\n{server} }}"
    )
    process = subprocess.Popen(["nginx", "-c", str(conf), "-e", "stderr"])
    try:
        for _ in range(50):
            assert process.poll() is None, "nginx exited"
            try:
                if _get(f"http://127.0.0.1:{port}/") == 200:
                    break
            except OSError:
                time.sleep(0.1)
        assert _get(f"http://127.0.0.1:{port}/rspamd-ui/") == 401
        assert _get(f"http://127.0.0.1:{port}/rspamd-ui/", "dms_session=valid") == 502
        assert _get(f"http://127.0.0.1:{port}/internal/session", "dms_session=valid") == 404
        assert _get(f"http://127.0.0.1:{port}/") == 200
    finally:
        process.terminate()
        process.wait(timeout=10)
        backend.shutdown()
