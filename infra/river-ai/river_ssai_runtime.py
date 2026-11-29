"""Local-only allowlist policy for RiverSSAI bounded no-cost tasks.

No external provider, payment, shell or production capability is authorized.
Identity, OS confinement and operational controls remain separate boundaries.
"""
from __future__ import annotations
import re

ALLOWED = frozenset({"echo", "json_validate", "metrics_report"})
_SHA256 = re.compile(r"^[0-9a-f]{64}$")


class LocalNoCostPolicy:
    def __call__(self, owner, capability, summary, payload):
        return (
            type(owner) is str and bool(owner.strip()) and len(owner) <= 128
            and type(capability) is str and capability in ALLOWED
            and type(summary) is str and len(summary) <= 500
            and type(payload) is dict
        )

    def authorize(self, kind, owner, *, worker_subject=None, payload_sha256=None,
                  idempotency_key=None, attempt=None):
        if type(kind) is not str or kind not in ALLOWED:
            return None
        if type(owner) is not str or not owner.strip() or len(owner) > 128:
            return None
        if type(worker_subject) is not str or not worker_subject.strip() or len(worker_subject) > 128:
            return None
        if type(payload_sha256) is not str or not _SHA256.fullmatch(payload_sha256):
            return None
        if type(idempotency_key) is not str or not idempotency_key or len(idempotency_key) > 128:
            return None
        if type(attempt) is not int or attempt < 1:
            return None
        return {"kind":kind,"owner":owner,"worker_subject":worker_subject,
                "payload_sha256":payload_sha256,"idempotency_key":idempotency_key,"attempt":attempt}

    @staticmethod
    def finish(authorization, success):
        return type(authorization) is dict and success is True

    @staticmethod
    def refund(authorization):
        return type(authorization) is dict
