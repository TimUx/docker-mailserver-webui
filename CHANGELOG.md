# Changelog

## 1.0.36

### Added
- Support for docker-mailserver v18. The settings page follows the defaults of the version you run: since v18, Rspamd is on and Amavis is off unless you say otherwise.
- The settings page shows the new v18 variables and warns about the ones that no longer exist.
- Every release is now tested against real v17 and v18 mail servers.

### Fixed
- Deleting an alias or a Dovecot master user failed when it was the last one on the list.
- Deleting a relay host uses the server's own command when it has one.

### Changed
- Updated the Python packages and React Router.

## 1.0.35

### Fixed
- The database was read-only for anyone upgrading from a version before 1.0.22, because the volume still belonged to root. Nothing could be saved, and the panel returned 502 if the admin email or password had changed. The container now corrects the owner at startup.
- A Docker secret called `webui_secret_key` was ignored, so a random key was used and every restart closed all sessions.

### Security
- The auto-generated `SECRET_KEY` is no longer written to the log.

### Changed
- Updated React 19, Zustand 5, TypeScript 7, Vite, the Python packages and the GitHub Actions.

## 1.0.34

### Security
- Fixes CVE-2025-47273, CVE-2026-59890 and GHSA-xmj3-9gf7-h52w. The image no longer contains `pip` (which bundles setuptools 70.3.0) or the second Python that Alpine's `supervisor` package pulled in.
- React Router 7 fixes the open redirect advisories of version 6.

### Changed
- Updated fastapi, uvicorn, sqlalchemy, pydantic-settings, python-multipart, httpx and qrcode.
- `frontend/package-lock.json` is now in the repository, so every build uses the same packages.
- Dependabot looks in the right folders, groups its updates and runs once a week.

### Fixed
- The image was missing `favicon.svg`.

### Removed
- `backend/Dockerfile` and `frontend/Dockerfile`, which nothing used. The image is built from `docker/webui.Dockerfile`.

## Unreleased

### Added
- Support for docker-mailserver v17 with Rspamd, Valkey and ClamAV inside the mailserver container. Layout and DMS version are detected automatically; images referenced by digest show the right version.
- Valkey is recognised and labelled as such (`product` field in the API).
- Status `disabled` for services switched off in docker-mailserver.
- `HEALTHCHECK` in the image, which checks `/health` through nginx.
- Warning at startup when a container name stored in the database does not exist.
- Image smoke test (`docker/smoke-test.sh`).

### Changed
- If a service runs inside docker-mailserver, restarting it uses `supervisorctl` and never restarts the whole mailserver.
- If a service runs inside docker-mailserver, ClamAV counts as running only if clamd answers `PING`.
- A CLI that runs but reports an error, including `NOAUTH`, is shown as `degraded`; other CLIs are tried only if the program is missing.
- With DMS v17, DKIM keys are written to `/tmp/docker-mailserver/rspamd/dkim/<domain>-<selector>.private`.
- Existing DKIM keys are never overwritten. To rotate a key, use a new selector. Domain and selector are strictly validated (a selector may not contain dots).
- The publish workflow sets the `latest` tag only on the default branch.

### Security
- Values of settings that cannot be applied are no longer logged.
