#!/bin/sh
set -e

# Read Docker secrets from /run/secrets/ and export as env vars
for secret_file in /run/secrets/*; do
  [ -f "$secret_file" ] || continue
  var_name=$(basename "$secret_file" | tr '[:lower:]' '[:upper:]')
  export "$var_name"="$(cat "$secret_file")"
done

# Grant docker.sock access to the webui user so uvicorn can run docker exec
if [ -S /var/run/docker.sock ]; then
  DOCKER_GID=$(stat -c '%g' /var/run/docker.sock)
  if ! getent group "$DOCKER_GID" > /dev/null 2>&1; then
    groupadd -g "$DOCKER_GID" dockersock
  fi
  DOCKER_GROUP=$(getent group "$DOCKER_GID" | cut -d: -f1)
  usermod -aG "$DOCKER_GROUP" webui 2>/dev/null || true
fi

# Generate nginx config from template, substituting RSPAMD_WEB_HOST
RSPAMD_WEB_HOST="${RSPAMD_WEB_HOST:-mail-rspamd:11334}"
export RSPAMD_WEB_HOST

envsubst '${RSPAMD_WEB_HOST}' \
  < /etc/nginx/conf.d/default.conf.template \
  > /etc/nginx/conf.d/default.conf

exec "$@"
