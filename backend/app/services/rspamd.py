"""Proxy calls to the Rspamd controller API running inside the mail server stack."""
from __future__ import annotations

import json
import logging
import urllib.error
import urllib.request

from app.core.config import get_settings

logger = logging.getLogger(__name__)


def _base_url() -> str:
    settings = get_settings()
    return settings.rspamd_controller_url.removesuffix("/stat").rstrip("/")


def _request(path: str, *, method: str = "GET", body: bytes | None = None, timeout: float = 10) -> dict | list:
    settings = get_settings()
    url = f"{_base_url()}{path}"
    req = urllib.request.Request(url, method=method, data=body)
    if settings.rspamd_controller_password:
        req.add_header("Password", settings.rspamd_controller_password)
    if body is not None:
        req.add_header("Content-Type", "application/octet-stream")
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode())


def get_stat() -> dict:
    return _request("/stat")


def get_actions() -> dict:
    data = _request("/actions")
    if isinstance(data, list):
        return {
            item["action"]: item["value"]
            for item in data
            if isinstance(item, dict)
            and isinstance(item.get("action"), str)
            and isinstance(item.get("value"), (int, float))
        }
    return data if isinstance(data, dict) else {}


def get_history(limit: int = 50, offset: int = 0) -> dict:
    return _request(f"/history?limit={limit}&offset={offset}")


def learn_spam(message: bytes) -> dict:
    return _request("/learnspam", method="POST", body=message)


def learn_ham(message: bytes) -> dict:
    return _request("/learnham", method="POST", body=message)


def get_errors() -> list:
    data = _request("/errors")
    return data if isinstance(data, list) else []


def get_neighbours() -> dict:
    data = _request("/neighbours")
    return data if isinstance(data, dict) else {}


def get_maps() -> list:
    data = _request("/maps")
    return data if isinstance(data, list) else []


def get_map_by_id(map_id: int) -> str:
    settings = get_settings()
    url = f"{_base_url()}/getmap"
    req = urllib.request.Request(url, method="GET")
    req.add_header("Map", str(map_id))
    if settings.rspamd_controller_password:
        req.add_header("Password", settings.rspamd_controller_password)
    with urllib.request.urlopen(req, timeout=10) as resp:
        return resp.read().decode()


def save_map(map_id: int, content: str) -> dict:
    settings = get_settings()
    url = f"{_base_url()}/savemap"
    body = content.encode()
    req = urllib.request.Request(url, method="POST", data=body)
    req.add_header("Map", str(map_id))
    if settings.rspamd_controller_password:
        req.add_header("Password", settings.rspamd_controller_password)
    with urllib.request.urlopen(req, timeout=10) as resp:
        return json.loads(resp.read().decode())
