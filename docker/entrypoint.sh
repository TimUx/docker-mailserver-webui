#!/bin/sh
set -e

# Read Docker secrets from /run/secrets/ and export as env vars
for secret_file in /run/secrets/*; do
  [ -f "$secret_file" ] || continue
  var_name=$(basename "$secret_file" | tr '[:lower:]' '[:upper:]')
  export "$var_name"="$(cat "$secret_file")"
done

# Generate nginx config from template, substituting RSPAMD_WEB_HOST
RSPAMD_WEB_HOST="${RSPAMD_WEB_HOST:-mail-rspamd:11334}"
export RSPAMD_WEB_HOST

envsubst '${RSPAMD_WEB_HOST}' \
  < /etc/nginx/conf.d/default.conf.template \
  > /etc/nginx/conf.d/default.conf

exec "$@"
