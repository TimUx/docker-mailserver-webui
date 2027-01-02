# Changelog

## 1.1.0 - 2027-01-02

### Added
- The published image is also available for `linux/arm64`.
- Support for docker-mailserver v18: Rspamd and Valkey count as on by default, the email settings show the defaults and new variables of the running version and warn about variables it ignores.
- CI runs the WebUI services against real docker-mailserver v16, v17 and v18 containers.
- Login limit: 5 failed logins per account and address within 5 minutes.
- Warning at startup if `SECRET_KEY` or `ADMIN_PASSWORD` is a published default.
- Interface in French, Spanish, Italian, Dutch, Polish and European Portuguese, in addition to English and German.
- MIT license.

### Changed
- `/rspamd-ui/` requires a WebUI session. Scripts that query Rspamd through this path must use the Rspamd controller directly.
- If `SECRET_KEY` is empty or a published default, sessions are signed with a random key, so users have to log in again after a restart. Stored IMAPSync passwords are not affected.

### Fixed
- The mail queue was always shown as empty.
- The alias page reported an error when there was no alias, e.g. after deleting the last one.
- With Rspamd inside docker-mailserver v16, a DKIM key was reported as created but not stored. It is now written to the config volume, and a key that cannot be stored is an error.
- Redis inside docker-mailserver v16 could not be restarted.
- The email settings showed Amavis as off by default for docker-mailserver before v18.

### Dependencies
- FastAPI 0.170.3.

## 1.0.1 - 2027-01-01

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

### Fixed
- Rspamd that is switched off inside docker-mailserver (`ENABLE_RSPAMD`) is shown as `disabled` instead of `degraded`.

### Dependencies
- Backend dependencies updated, including FastAPI 0.170.1, Uvicorn 0.58.0, SQLAlchemy 2.1.10, Psycopg 3.3.11, HTTPX 0.29.0, python-multipart 0.0.37 and cryptography 51.0.1.

### Security
- Values of settings that cannot be applied are no longer logged.
