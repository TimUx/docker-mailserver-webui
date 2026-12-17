FROM node:24-alpine AS frontend-build
WORKDIR /frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/tsconfig.json frontend/vite.config.ts frontend/index.html ./
COPY frontend/public ./public
COPY frontend/src ./src
COPY VERSION ../VERSION
RUN npm run build

FROM python:3.12-alpine AS backend-build
RUN apk add --no-cache gcc musl-dev libffi-dev libpq-dev
COPY backend/requirements.txt /tmp/req/
# --without-pip: pip bundles an old setuptools that scanners report. The venv is
# filled from outside, so the final image needs neither of them.
RUN python -m venv --without-pip /opt/venv \
    && pip --python /opt/venv/bin/python install --no-cache-dir \
        -r /tmp/req/requirements.txt

FROM python:3.12-alpine

WORKDIR /app
RUN apk add --no-cache nginx gettext ca-certificates curl docker-cli libpq \
    && pip uninstall -y --root-user-action=ignore pip \
    && rm -rf /usr/local/lib/python3.12/ensurepip

COPY --from=backend-build /opt/venv /opt/venv
ENV PATH="/opt/venv/bin:$PATH"

COPY backend/app ./app
COPY VERSION ./VERSION
RUN mkdir -p /etc/nginx/http.d
COPY infra/nginx/default.conf.template /etc/nginx/http.d/default.conf.template
COPY infra/supervisor/supervisord.conf /etc/supervisor/conf.d/supervisord.conf
COPY --from=frontend-build /frontend/dist /usr/share/nginx/html

RUN addgroup -S webui && adduser -S -G webui -s /sbin/nologin webui \
    && mkdir -p /var/log/imapsync /var/log/webui /var/log/mail /app/data /var/log/supervisor \
    && chown -R webui:webui /var/log/imapsync /var/log/webui /app/data \
    && rm -f /etc/nginx/http.d/default.conf

COPY docker/entrypoint.sh /entrypoint.sh
RUN chmod +x /entrypoint.sh

EXPOSE 80
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --start-interval=2s --retries=3 \
    CMD curl -fsS --noproxy '*' -o /dev/null http://127.0.0.1/health || exit 1
ENTRYPOINT ["/entrypoint.sh"]
CMD ["supervisord", "-n", "-c", "/etc/supervisor/conf.d/supervisord.conf"]
