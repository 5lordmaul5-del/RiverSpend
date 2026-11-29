"""Vendor-neutral River API request/response contract helpers (RC445).

These helpers intentionally do not implement public HTTP serving or authentication.
They are safe to import into a gateway implementation and are testable offline.
"""
from __future__ import annotations

from dataclasses import dataclass
from typing import Any

MAX_MESSAGE_CHARS = 4000
MAX_CONVERSATION_ID_CHARS = 128


class ContractError(ValueError):
    pass


@dataclass(frozen=True)
class AskRequest:
    message: str
    conversation_id: str | None = None


@dataclass(frozen=True)
class AskResponse:
    answer: str
    conversation_id: str
    request_id: str


def parse_ask_request(payload: Any) -> AskRequest:
    if not isinstance(payload, dict):
        raise ContractError("request body must be an object")
    message = payload.get("message")
    if not isinstance(message, str):
        raise ContractError("message must be a string")
    message = message.strip()
    if not message:
        raise ContractError("message must not be empty")
    if len(message) > MAX_MESSAGE_CHARS:
        raise ContractError("message exceeds maximum length")
    conversation_id = payload.get("conversation_id")
    if conversation_id is not None:
        if not isinstance(conversation_id, str):
            raise ContractError("conversation_id must be a string")
        conversation_id = conversation_id.strip()
        if not conversation_id or len(conversation_id) > MAX_CONVERSATION_ID_CHARS:
            raise ContractError("conversation_id is invalid")
    return AskRequest(message=message, conversation_id=conversation_id)


def serialize_ask_response(answer: Any, conversation_id: Any, request_id: Any) -> dict[str, str]:
    if not isinstance(answer, str) or not answer.strip():
        raise ContractError("answer must be a non-empty string")
    if not isinstance(conversation_id, str) or not conversation_id.strip():
        raise ContractError("conversation_id must be a non-empty string")
    if not isinstance(request_id, str) or not request_id.strip():
        raise ContractError("request_id must be a non-empty string")
    return {
        "answer": answer.strip(),
        "conversation_id": conversation_id.strip(),
        "request_id": request_id.strip(),
    }
