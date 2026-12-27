# Docker Mailserver WebUI

> Modern, secure admin panel for [docker-mailserver](https://github.com/docker-mailserver/docker-mailserver). 23 pages, 14 languages, mobile-ready.

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![GitHub Release](https://img.shields.io/github/v/release/SurMod/docker-mailserver-webui?display_name=tag)](https://github.com/SurMod/docker-mailserver-webui/releases)
[![Docker Hub](https://img.shields.io/badge/Docker_Hub-harlekesp/docker--mailserver--webui-2496ED?logo=docker&logoColor=white)](https://hub.docker.com/r/harlekesp/docker-mailserver-webui)
[![GHCR](https://img.shields.io/badge/GHCR-docker--mailserver--webui-181717?logo=github&logoColor=white)](https://github.com/SurMod/docker-mailserver-webui/pkgs/container/docker-mailserver-webui)
[![Multi-arch](https://img.shields.io/badge/Arch-amd64_%7C_arm64-orange)](https://hub.docker.com/r/harlekesp/docker-mailserver-webui)
[![FastAPI](https://img.shields.io/badge/Backend-FastAPI-009688?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![Python](https://img.shields.io/badge/Python-3.12-3776AB?logo=python&logoColor=white)](https://www.python.org/)
[![React](https://img.shields.io/badge/Frontend-React_+_TypeScript-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![DMS v16+](https://img.shields.io/badge/DMS-v16_%7C_v17_%7C_v18-green)](https://github.com/docker-mailserver/docker-mailserver)


<p align="center">
  <img src="docs/screenshots/01-login.png" alt="Login" width="80%">
</p>

<p align="center">
  <img src="docs/screenshots/02-dashboard.png" alt="Dashboard" width="80%">
</p>

<details>
<summary><strong>More screenshots (16 pages)</strong></summary>

| Accounts | Domains |
|----------|---------|
| ![Accounts](docs/screenshots/03-accounts.png) | ![Domains](docs/screenshots/04-domains.png) |

| Aliases | DKIM Keys |
|---------|-----------|
| ![Aliases](docs/screenshots/05-aliases.png) | ![DKIM Keys](docs/screenshots/06-dkim-keys.png) |

| DNS Wizard | Mail Profiles |
|------------|---------------|
| ![DNS Wizard](docs/screenshots/07-dns-wizard.png) | ![Mail Profiles](docs/screenshots/08-mail-profiles.png) |

| Observability | Fail2Ban |
|---------------|----------|
| ![Observability](docs/screenshots/09-observability.png) | ![Fail2Ban](docs/screenshots/10-fail2ban.png) |

| Relay Hosts | Restrictions |
|-------------|--------------|
| ![Relay Hosts](docs/screenshots/11-relay-hosts.png) | ![Restrictions](docs/screenshots/12-restrictions.png) |

| IMAPSync | Backup |
|----------|--------|
| ![IMAPSync](docs/screenshots/13-imapsync.png) | ![Backup](docs/screenshots/14-backup.png) |

| Logs | Settings |
|------|----------|
| ![Logs](docs/screenshots/15-logs.png) | ![Settings](docs/screenshots/16-settings.png) |

</details>

---

## Features

| Category | Details |
|----------|---------|
| **Pages** | Dashboard, Accounts, Domains, Aliases, DKIM, DNS Wizard, MTA-STS, Autodiscover, Mail Profiles, Observability, Fail2Ban, Relay Hosts, Restrictions, Rspamd UI, Mail Stats, Mail Queue, IMAPSync, Backup, Logs, Settings, Dovecot Master, Login, 2FA Setup |
| **Languages** | 🇬🇧 🇩🇪 🇪🇸 🇫🇷 🇮🇹 🇵🇹 🇳🇱 🇵🇱 🇷🇺 🇨🇳 🇯🇵 🇰🇷 🇸🇦 🇹🇷 — auto-detected, dropdown selector |
| **Security** | JWT auth, 2FA/TOTP, CSRF protection, bcrypt passwords, audit logging, encrypted credentials |
| **DMS versions** | v16, v17 and v18 fully supported, auto-detects version and service layout |
| **Responsive** | Mobile-first with dark/light theme |
| **Icons** | Pure SVG — no emoji dependency, renders everywhere |
| **No docker.sock abuse** | Only uses `docker exec` for specific DMS commands |

---

## Quick Start

Add the WebUI service to your existing docker-mailserver `docker-compose.yml`:

```yaml
services:
  mailserver:
    image: ghcr.io/docker-mailserver/docker-mailserver:latest
    container_name: mailserver
    # ... your existing mailserver config ...

  webui:
    image: harlekesp/docker-mailserver-webui:latest
    # or: ghcr.io/surmod/docker-mailserver-webui:latest
    container_name: mail-webui
    restart: unless-stopped
    ports:
      - "80:80"
    volumes:
      - mail-state:/var/mail-state
      - mail-config:/tmp/docker-mailserver
      - /var/run/docker.sock:/var/run/docker.sock:ro
    environment:
      - DMS_CONTAINER_NAME=mailserver
      - SECRET_KEY=change-me-use-openssl-rand-hex-32
      - ADMIN_EMAIL=admin@yourdomain.com
      - ADMIN_PASSWORD=YourSecurePassword123!
    depends_on:
      - mailserver
```

```bash
docker compose up -d
```

Open `http://your-server` and log in.

> **Important:** Change `SECRET_KEY` and `ADMIN_PASSWORD` before deploying to production. Generate a strong secret with `openssl rand -hex 32`.

---

## Configuration

All configuration is done via environment variables in `docker-compose.yml`:

| Variable | Default | Description |
|----------|---------|-------------|
| `SECRET_KEY` | (random) | **Set in production.** JWT signing key (`openssl rand -hex 32`) |
| `ADMIN_EMAIL` | `admin@example.com` | Initial admin account email |
| `ADMIN_PASSWORD` | `ChangeMe123!` | Initial admin password — **change immediately** |
| `DMS_CONTAINER_NAME` | `mail-server` | Your docker-mailserver container name |
| `DATABASE_URL` | `sqlite:///./data/webui.db` | SQLite (default) or PostgreSQL |
| `RSPAMD_CONTAINER_NAME` | `mail-rspamd` | Rspamd container (same as DMS for v17+ internal) |
| `REDIS_CONTAINER_NAME` | `mail-redis` | Redis/Valkey container (same as DMS for v17+ internal) |
| `CLAMAV_CONTAINER_NAME` | `mail-clamav` | ClamAV container (same as DMS for v17+ internal) |
| `LOG_LEVEL` | `INFO` | Logging verbosity |

> All settings can also be changed at runtime via **Settings → Application Settings**.

**DMS v17 or later with internal services** — point all container names to the same container:

```yaml
environment:
  - DMS_CONTAINER_NAME=mailserver
  - RSPAMD_CONTAINER_NAME=mailserver
  - REDIS_CONTAINER_NAME=mailserver
  - CLAMAV_CONTAINER_NAME=mailserver
```

See the [Wiki](../../wiki) for full configuration reference.

---

## Architecture

| Layer | Technology |
|-------|-----------|
| **Container** | Single image — backend + frontend bundled · **amd64 + arm64** |
| **Backend** | Python 3.12 · FastAPI · SQLAlchemy · Pydantic |
| **Frontend** | React · TypeScript · Vite (Node 24) · served by Nginx |
| **Database** | SQLite (default) · PostgreSQL (optional) |
| **Integrations** | docker-mailserver · Rspamd · Redis/Valkey · ClamAV |

The WebUI communicates with docker-mailserver via `docker exec` commands. No agent or sidecar required inside the mailserver container.

---

## DMS Version Compatibility

| DMS Version | Support | Notes |
|-------------|---------|-------|
| **v18** | Full | Rspamd by default, new settings — auto-detected |
| **v17** | Full | Valkey, new DKIM paths, supervisorctl — auto-detected |
| **v16** | Full | Redis, Dovecot 2.4, Debian 13 — all supported |
| **v15** | Partial | Basic features work. OpenDKIM format not supported |
| **v14** | Partial | Basic features work. Some minor path differences |

---

## Security

- **JWT + HttpOnly cookies** — sessions never exposed to JavaScript
- **2FA/TOTP** — optional two-factor authentication
- **CSRF** — double-submit cookie on all mutations
- **Pydantic validation** — all inputs validated before reaching business logic
- **Encrypted credentials** — IMAPSync passwords encrypted at rest (Fernet)
- **No shell injection** — Docker CLI calls use argument lists, never shell interpolation

---

## Documentation

Full documentation is available in the **[Wiki](../../wiki)**:

- [Installation Guide](../../wiki/Installation)
- [Pages & Features](../../wiki/Pages-and-Features)
- [API Reference](../../wiki/API-Reference)
- [Production Deployment](../../wiki/Production-Deployment)
- [Troubleshooting](../../wiki/Troubleshooting)

---

## Contributing

Contributions are welcome! Please open an issue or pull request.

---

## Credits

Originally inspired by [TimUx/docker-mailserver-webui](https://github.com/TimUx/docker-mailserver-webui). Actively developed and maintained by [SurMod](https://github.com/SurMod).

## License

[MIT](LICENSE)
