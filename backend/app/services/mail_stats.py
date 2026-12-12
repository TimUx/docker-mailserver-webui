"""Parse Postfix mail logs and return aggregated statistics."""
from __future__ import annotations

import logging
import re
from collections import defaultdict

from app.services.docker_cli import docker_exec
from app.core.config import get_settings

logger = logging.getLogger(__name__)
settings = get_settings()

_TS_RE = re.compile(r"^(\d{4}-\d{2}-\d{2})T")
_FROM_RE = re.compile(r"from=<([^>]*)>")
_TO_RE = re.compile(r"to=<([^>]*)>")
_STATUS_RE = re.compile(r"status=(\w+)")
_SIZE_RE = re.compile(r"size=(\d+)")
_MILTER_RE = re.compile(r"milter-reject:.*?(\d\.\d\.\d)")
_NOQUEUE_RE = re.compile(r"NOQUEUE:\s*reject")


def _extract_domain(addr: str) -> str:
    return addr.rsplit("@", 1)[-1].lower() if "@" in addr else addr.lower()


def get_mail_stats() -> dict:
    result = docker_exec(
        settings.dms_container_name,
        ["cat", "/var/log/mail/mail.log"],
        timeout=30,
    )
    if not result.ok:
        return {"error": result.output}

    lines = result.stdout.splitlines()

    sent_per_day: dict[str, int] = defaultdict(int)
    received_per_day: dict[str, int] = defaultdict(int)
    rejected_per_day: dict[str, int] = defaultdict(int)
    bounced_per_day: dict[str, int] = defaultdict(int)
    top_senders: dict[str, int] = defaultdict(int)
    top_recipients: dict[str, int] = defaultdict(int)
    top_sender_domains: dict[str, int] = defaultdict(int)
    top_recipient_domains: dict[str, int] = defaultdict(int)
    total_size = 0
    total_sent = 0
    total_received = 0
    total_rejected = 0
    total_bounced = 0
    total_deferred = 0

    queue_from: dict[str, str] = {}

    for line in lines:
        ts_m = _TS_RE.match(line)
        day = ts_m.group(1) if ts_m else ""

        if _NOQUEUE_RE.search(line) or "milter-reject" in line:
            if day:
                rejected_per_day[day] += 1
            total_rejected += 1
            continue

        from_m = _FROM_RE.search(line)
        to_m = _TO_RE.search(line)
        size_m = _SIZE_RE.search(line)
        status_m = _STATUS_RE.search(line)

        if "postfix/qmgr" in line and from_m and size_m:
            qid_m = re.search(r":\s+([A-F0-9]+):", line)
            if qid_m:
                queue_from[qid_m.group(1)] = from_m.group(1)
            if size_m:
                total_size += int(size_m.group(1))

        if status_m:
            status = status_m.group(1)
            if status == "sent":
                is_outbound = "postfix/smtp[" in line
                is_lmtp = "postfix/lmtp" in line

                if to_m:
                    addr = to_m.group(1)
                    top_recipients[addr] += 1
                    top_recipient_domains[_extract_domain(addr)] += 1

                qid_m = re.search(r":\s+([A-F0-9]+):", line)
                sender = ""
                if qid_m and qid_m.group(1) in queue_from:
                    sender = queue_from[qid_m.group(1)]
                    top_senders[sender] += 1
                    top_sender_domains[_extract_domain(sender)] += 1

                if is_outbound:
                    total_sent += 1
                    if day:
                        sent_per_day[day] += 1
                elif is_lmtp:
                    total_received += 1
                    if day:
                        received_per_day[day] += 1
                else:
                    total_sent += 1
                    if day:
                        sent_per_day[day] += 1
            elif status == "bounced":
                total_bounced += 1
                if day:
                    bounced_per_day[day] += 1
            elif status == "deferred":
                total_deferred += 1

    all_days = sorted(set(
        list(sent_per_day.keys()) +
        list(received_per_day.keys()) +
        list(rejected_per_day.keys()) +
        list(bounced_per_day.keys())
    ))

    daily = [
        {
            "date": d,
            "sent": sent_per_day.get(d, 0),
            "received": received_per_day.get(d, 0),
            "rejected": rejected_per_day.get(d, 0),
            "bounced": bounced_per_day.get(d, 0),
        }
        for d in all_days
    ]

    def top_n(d: dict[str, int], n: int = 10) -> list[dict]:
        return [{"name": k, "count": v} for k, v in sorted(d.items(), key=lambda x: -x[1])[:n]]

    return {
        "summary": {
            "total_sent": total_sent,
            "total_received": total_received,
            "total_rejected": total_rejected,
            "total_bounced": total_bounced,
            "total_deferred": total_deferred,
            "total_size_bytes": total_size,
        },
        "daily": daily,
        "top_senders": top_n(top_senders),
        "top_recipients": top_n(top_recipients),
        "top_sender_domains": top_n(top_sender_domains),
        "top_recipient_domains": top_n(top_recipient_domains),
    }
