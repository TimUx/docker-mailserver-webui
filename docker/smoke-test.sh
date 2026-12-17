#!/bin/sh
# Smoke test for the built image: nginx must start without a resolvable rspamd
# host, and must proxy /rspamd-ui/ with the forwarding headers once it exists.
# Usage: docker/smoke-test.sh <image>
set -eu

image="${1:?usage: $0 <image>}"
id="webui-smoke-$$"
trap 'docker rm -f "$id" "$id-rspamd" >/dev/null 2>&1 || true; docker network rm "$id" >/dev/null 2>&1 || true; docker volume rm "$id" >/dev/null 2>&1 || true' EXIT
trap 'exit 1' INT TERM

fail() { echo "FAIL: $1" >&2; docker logs "$id" >&2 || true; exit 1; }
code() { docker exec "$id" curl -s -o /dev/null -w '%{http_code}' --max-time 20 "$@" || true; }
expect() {
  expected="$1"; shift
  actual="$(code "$@")"
  [ "$actual" = "$expected" ] || fail "expected $expected, got $actual for $*"
  echo "ok: $expected $*"
}

# pip bundles an old setuptools with known CVEs; the image must not ship either.
leftovers="$(docker run --rm --entrypoint find "$image" / -xdev \( -name 'setuptools-*.dist-info' -o -name 'pip-*' \))"
[ -z "$leftovers" ] || { echo "FAIL: pip or setuptools in the image: $leftovers" >&2; exit 1; }
echo "ok: no pip or setuptools in the image"

docker network create "$id" >/dev/null
# A volume from before v1.0.22: the folder and the database belong to root.
docker run --rm -v "$id:/app/data" --entrypoint sh "$image" -c \
  'touch /app/data/webui.db && chown -R root:root /app/data'
docker run -d --name "$id" --network "$id" -v "$id:/app/data" -e WEBUI_SECRET_KEY=smoke-test \
  -e RSPAMD_WEB_HOST=smoke-rspamd:11334 "$image" >/dev/null

i=0
until [ "$(docker inspect -f '{{.State.Health.Status}}' "$id")" = healthy ]; do
  i=$((i + 1)); [ "$i" -lt 60 ] || fail "container did not become healthy"
  sleep 1
done
echo "ok: healthy with an unresolvable RSPAMD_WEB_HOST"
docker exec -u webui "$id" test -w /app/data/webui.db || fail "webui cannot write to the database"
echo "ok: database of an old root-owned volume is writable"
if docker logs "$id" 2>&1 | grep -q 'default insecure value'; then fail "WEBUI_SECRET_KEY was ignored"; fi
echo "ok: WEBUI_SECRET_KEY is used as SECRET_KEY"
expect 200 http://127.0.0.1/health
expect 200 http://127.0.0.1/
expect 401 http://127.0.0.1/rspamd-ui/

# Login to get a session cookie (auth_request protects /rspamd-ui/)
docker exec "$id" curl -s -o /dev/null -c /tmp/cookies \
  -H 'Content-Type: application/json' \
  -d '{"email":"admin@example.com","password":"ChangeMe123!"}' \
  http://127.0.0.1/api/auth/login \
  || fail "login failed"
echo "ok: logged in"

acode() { docker exec "$id" curl -s -o /dev/null -w '%{http_code}' -b /tmp/cookies --max-time 20 "$@" || true; }
aexpect() {
  expected="$1"; shift
  actual="$(acode "$@")"
  [ "$actual" = "$expected" ] || fail "expected $expected, got $actual for $*"
  echo "ok: $expected $*"
}

# Stand-in for rspamd with secure_ip: like rspamd, it skips the password only
# for trusted clients, i.e. if no forwarding header reveals the real client.
docker run -d --name "$id-rspamd" --network "$id" --network-alias smoke-rspamd \
  --entrypoint python "$image" -c '
from http.server import BaseHTTPRequestHandler, HTTPServer
class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        proxied = self.headers.get("X-Forwarded-For") and self.headers.get("X-Real-IP")
        allowed = not proxied or self.headers.get("Password") == "smoke"
        self.send_response(404 if self.path != "/stat" else 200 if allowed else 401)
        self.end_headers()
HTTPServer(("", 11334), Handler).serve_forever()' >/dev/null

i=0
until [ "$(acode http://127.0.0.1/rspamd-ui/stat)" = 401 ]; do
  i=$((i + 1)); [ "$i" -lt 20 ] || fail "/rspamd-ui/stat without password must return 401"
  sleep 3 # nginx caches the failed lookup
done
echo "ok: 401 /rspamd-ui/stat without password (authenticated, rspamd denies)"
aexpect 200 -H 'Password: smoke' http://127.0.0.1/rspamd-ui/stat

docker stop -t 1 "$id" >/dev/null
echo "smoke test passed"
