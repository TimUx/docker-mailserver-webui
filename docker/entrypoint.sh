#!/bin/sh
set -e

# Read Docker secrets from /run/secrets/ and export as env vars
for secret_file in /run/secrets/*; do
  [ -f "$secret_file" ] || continue
  var_name=$(basename "$secret_file" | tr '[:lower:]' '[:upper:]')
  export "$var_name"="$(cat "$secret_file")"
done

# The secret may also be called webui_secret_key, so it does not clash with
# other services in the same compose file.
if [ -z "${SECRET_KEY:-}" ] && [ -n "${WEBUI_SECRET_KEY:-}" ]; then
  export SECRET_KEY="$WEBUI_SECRET_KEY"
fi

# uvicorn runs as webui since v1.0.22. Volumes created by older versions belong
# to root, and then the database is read-only.
chown -R webui:webui /app/data /var/log/webui /var/log/imapsync \
  || echo "WARNING: could not change the owner of the data folders" >&2

# Grant docker.sock access to the webui user so uvicorn can run docker exec
if [ -S /var/run/docker.sock ]; then
  DOCKER_GID=$(stat -c '%g' /var/run/docker.sock)
  if ! getent group "$DOCKER_GID" > /dev/null 2>&1; then
    addgroup -g "$DOCKER_GID" -S dockersock
  fi
  DOCKER_GROUP=$(getent group "$DOCKER_GID" | cut -d: -f1)
  addgroup webui "$DOCKER_GROUP" 2>/dev/null || true
fi

# Generate nginx config from template, substituting RSPAMD_WEB_HOST
RSPAMD_WEB_HOST="${RSPAMD_WEB_HOST:-mail-rspamd:11334}"
export RSPAMD_WEB_HOST

NGINX_CONF_DIR="/etc/nginx/http.d"
[ -d "$NGINX_CONF_DIR" ] || NGINX_CONF_DIR="/etc/nginx/conf.d"

envsubst '${RSPAMD_WEB_HOST}' \
  < "$NGINX_CONF_DIR/default.conf.template" \
  > "$NGINX_CONF_DIR/default.conf"

exec "$@"
