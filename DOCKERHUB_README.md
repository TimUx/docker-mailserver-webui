# Docker Mailserver WebUI

Modern, secure admin panel for [docker-mailserver](https://github.com/docker-mailserver/docker-mailserver).

**23 pages** | **14 languages** | **DMS v16, v17 & v18** | **Multi-arch (amd64 + arm64)**

[![GitHub](https://img.shields.io/badge/GitHub-Source-181717?logo=github)](https://github.com/SurMod/docker-mailserver-webui)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](https://github.com/SurMod/docker-mailserver-webui/blob/main/LICENSE)

---

## Quick Start

```bash
docker pull harlekesp/docker-mailserver-webui:latest
```

### Docker Compose (recommended)

Add this service to your existing `docker-mailserver` compose file:

```yaml
services:
  mailserver:
    image: ghcr.io/docker-mailserver/docker-mailserver:latest
    # ... your existing config ...

  webui:
    image: harlekesp/docker-mailserver-webui:latest
    container_name: mail-webui
    restart: unless-stopped
    ports:
      - "80:80"
    volumes:
      - mailserver-data:/var/mail-state
      - mailserver-config:/tmp/docker-mailserver
      - /var/run/docker.sock:/var/run/docker.sock:ro
    environment:
      - DMS_CONTAINER_NAME=mailserver
      - SECRET_KEY=change-me-to-a-random-string
      - ADMIN_PASSWORD=YourSecurePassword123!
    depends_on:
      - mailserver
```

Open `http://your-server` and log in with your admin credentials.

---

## Features

| Category | Details |
|----------|---------|
| **Pages** | Dashboard, Accounts, Domains, Aliases, DKIM, DNS Wizard, MTA-STS, Autodiscover, Mail Profiles, Observability, Fail2Ban, Relay Hosts, Restrictions, Rspamd UI, Mail Stats, Mail Queue, IMAPSync, Backup, Logs, Settings, Dovecot Master, Login, 2FA Setup |
| **Languages** | EN, DE, ES, FR, IT, PT, NL, PL, RU, ZH, JA, KO, AR, TR — auto-detected |
| **Security** | JWT auth, 2FA/TOTP, CSRF protection, bcrypt passwords, audit logging, encrypted credentials |
| **DMS** | v16, v17 and v18 fully supported, auto-detects version and service layout |
| **UI** | Mobile-first responsive, dark/light theme, pure SVG icons |
| **Wizards** | DNS record generator, MTA-STS policy wizard, Autodiscover setup generator |

---

## Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `DMS_CONTAINER_NAME` | `mailserver` | Name of your docker-mailserver container |
| `SECRET_KEY` | (random) | JWT signing key — set a fixed value in production |
| `ADMIN_PASSWORD` | `ChangeMe123!` | Admin password (change immediately!) |
| `ADMIN_EMAIL` | `admin@example.com` | Admin login email |
| `LOG_LEVEL` | `INFO` | Logging verbosity |

---

## Docker Secrets

Sensitive variables can be passed via [Docker secrets](https://docs.docker.com/engine/swarm/secrets/) instead of environment variables:

```yaml
services:
  webui:
    image: harlekesp/docker-mailserver-webui:latest
    secrets:
      - secret_key
      - admin_password
    environment:
      - DMS_CONTAINER_NAME=mailserver
      - ADMIN_EMAIL=admin@yourdomain.com

secrets:
  secret_key:
    file: ./secrets/secret_key.txt
  admin_password:
    file: ./secrets/admin_password.txt
```

Files in `/run/secrets/` are automatically exported as uppercase environment variables (`secret_key` → `SECRET_KEY`). The secret key file can also be called `webui_secret_key`.

---

## Supported Architectures

| Architecture | Tag |
|:---:|---|
| x86-64 | `amd64` |
| ARM64 | `arm64` |

Multi-arch manifest — Docker automatically pulls the correct image for your platform.

---

## Tags

| Tag | Description |
|-----|-------------|
| `latest` | Latest stable release from main branch |
| `1.0.31` | Specific version (pinned) |

---

## Screenshots

See the full gallery at [GitHub](https://github.com/SurMod/docker-mailserver-webui#readme).

---

## Source Code

[https://github.com/SurMod/docker-mailserver-webui](https://github.com/SurMod/docker-mailserver-webui)

## License

MIT
