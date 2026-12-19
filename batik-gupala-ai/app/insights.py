"""Fitur generatif AI Insight: angka dihitung backend, model hanya menarasikan."""

from __future__ import annotations

import json
import re
from typing import Any

from . import history
from .errors import ApiError
from .llm import chat_completion
from .prompts.chat import build_insight_messages
from .schemas import InsightRequest

_JSON_BLOCK_RE = re.compile(r"\{.*\}", re.DOTALL)


def _parse_json_object(content: str) -> dict[str, Any]:
    match = _JSON_BLOCK_RE.search(content or "")
    if not match:
        raise ValueError("Tidak ada objek JSON pada respons model.")
    return json.loads(match.group(0))


async def generate_insight(payload: InsightRequest) -> dict[str, Any]:
    period_from = payload.from_.isoformat() if payload.from_ else None
    period_to = payload.to.isoformat() if payload.to else None
    messages = build_insight_messages(
        focus=payload.focus,
        metrics=payload.metrics,
        period_from=period_from,
        period_to=period_to,
    )

    result = await chat_completion(messages, max_tokens=600, temperature=0.2)

    try:
        parsed = _parse_json_object(str(result.get("content", "")))
        title = str(parsed.get("title", "")).strip()
        summary = str(parsed.get("summary", "")).strip()
        raw_bullets = parsed.get("bullets", [])
        if not isinstance(raw_bullets, list):
            raise ValueError("Field bullets harus berupa list.")
        bullets = [str(item).strip() for item in raw_bullets if str(item).strip()]
        if not title or not summary or not bullets:
            raise ValueError("Field title, summary, dan bullets wajib terisi.")
    except (ValueError, TypeError, json.JSONDecodeError) as exc:
        raise ApiError(
            status_code=502,
            code="ai_invalid_response",
            message="Model AI mengembalikan format yang tidak valid. Silakan coba lagi.",
        ) from exc

    bullets = bullets[:5]
    model = str(result.get("model", ""))
    provider = str(result.get("provider", ""))
    insight_id, created_at = history.save_insight(
        focus=payload.focus,
        period_from=period_from,
        period_to=period_to,
        title=title,
        summary=summary,
        bullets=bullets,
        model=model,
        provider=provider,
    )
    return {
        "id": insight_id,
        "createdAt": created_at,
        "focus": payload.focus,
        "title": title,
        "summary": summary,
        "bullets": bullets,
        "model": model,
        "provider": provider,
    }
