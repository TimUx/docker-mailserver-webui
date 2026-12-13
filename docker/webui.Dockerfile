FROM node:24-alpine AS frontend-build
WORKDIR /frontend
COPY frontend/package.json frontend/tsconfig.json frontend/vite.config.ts frontend/index.html ./
COPY frontend/src ./src
COPY VERSION ../VERSION
RUN npm install && npm run build

FROM python:3.12-alpine

WORKDIR /app
RUN apk add --no-cache \
    nginx supervisor gettext ca-certificates curl docker-cli \
    libpq

RUN apk add --no-cache --virtual .build-deps \
    gcc musl-dev libffi-dev libpq-dev

RUN pip install --no-cache-dir --upgrade pip setuptools

COPY backend/requirements.txt ./requirements.txt
RUN pip install --no-cache-dir -r requirements.txt \
    && apk del .build-deps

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
CMD ["/usr/bin/supervisord", "-n", "-c", "/etc/supervisor/conf.d/supervisord.conf"]
