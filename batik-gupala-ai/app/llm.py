"""Adapter LLM OpenAI-compatible (Dattio AI / Gemini) dengan fallback berurutan."""

from __future__ import annotations

import time

import httpx

from . import config

# Kunci yang terkena kuota/auth error dilewati selama cooldown agar request
# berikutnya tidak membuang waktu mencoba kunci yang sama berulang kali.
_key_cooldowns: dict[str, float] = {}


def _key_ref(provider: dict) -> str:
    return str(provider.get("key_ref") or f"{provider.get('name')}:0")


def _is_cooling(provider: dict, now: float) -> bool:
    return _key_cooldowns.get(_key_ref(provider), 0.0) > now


def _mark_cooldown(provider: dict) -> None:
    _key_cooldowns[_key_ref(provider)] = time.monotonic() + config.LLM_KEY_COOLDOWN_SECONDS


def _clear_cooldown(provider: dict) -> None:
    _key_cooldowns.pop(_key_ref(provider), None)


class LLMError(Exception):
    def __init__(
        self,
        code: str,
        message: str,
        status_code: int = 502,
        provider: str | None = None,
    ):
        super().__init__(message)
        self.code = code
        self.message = message
        self.status_code = status_code
        self.provider = provider


def _is_quota_error(status_code: int, body: str) -> bool:
    lower = body.lower()
    if status_code == 429:
        return True
    markers = (
        "quota",
        "kuota",
        "insufficient",
        "rate limit",
        "too many requests",
        "billing",
        "credit",
        "token habis",
    )
    return any(marker in lower for marker in markers)


async def _call_provider(
    provider: dict,
    messages: list[dict],
    temperature: float,
    max_tokens: int,
    timeout: float | None = None,
) -> dict:
    url = f"{provider['base_url'].rstrip('/')}/chat/completions"
    headers = {
        "Authorization": f"Bearer {provider['api_key']}",
        "Content-Type": "application/json",
    }
    payload = {
        "model": provider["model"],
        "messages": messages,
        "temperature": temperature,
        "max_tokens": max_tokens,
    }
    if config.LLM_REASONING_EFFORT:
        payload["reasoning_effort"] = config.LLM_REASONING_EFFORT
    async with httpx.AsyncClient(
        timeout=timeout or config.LLM_TIMEOUT_SECONDS
    ) as client:
        response = await client.post(url, headers=headers, json=payload)

    if response.status_code >= 400:
        body = response.text[:1000]
        if _is_quota_error(response.status_code, body):
            raise _ProviderFailure(
                code="ai_quota_exceeded",
                message="Layanan AI sedang mencapai batas kuota. Silakan coba lagi beberapa saat lagi.",
                status_code=503,
                provider=provider["model"],
            )
        if response.status_code in (401, 403):
            raise _ProviderFailure(
                code="ai_auth_error",
                message="Konfigurasi API layanan AI tidak valid. Hubungi pengelola layanan.",
                status_code=502,
                provider=provider["model"],
            )
        raise _ProviderFailure(
            code="ai_upstream_error",
            message="Layanan AI sedang mengalami gangguan. Silakan coba lagi beberapa saat lagi.",
            status_code=502,
            provider=provider["model"],
        )

    try:
        data = response.json()
        content = data["choices"][0]["message"]["content"]
    except (KeyError, IndexError, TypeError, ValueError) as exc:
        raise _ProviderFailure(
            code="ai_invalid_response",
            message="Layanan AI mengembalikan respons yang tidak valid. Silakan coba lagi.",
            status_code=502,
            provider=provider["model"],
        ) from exc

    return {
        "content": content,
        "model": data.get("model") or provider["model"],
        "provider": provider["name"],
        "usage": data.get("usage"),
    }


class _ProviderFailure(Exception):
    def __init__(self, code: str, message: str, status_code: int, provider: str):
        super().__init__(message)
        self.code = code
        self.message = message
        self.status_code = status_code
        self.provider = provider


async def chat_completion(
    messages: list[dict],
    *,
    temperature: float | None = None,
    max_tokens: int | None = None,
    model_mode: str | None = None,
    timeout: float | None = None,
    deadline: float | None = None,
) -> dict:
    """Panggil provider sesuai mode (auto/utama/cadangan). Error diterjemahkan ke pesan jelas."""
    normalized_mode = (model_mode or "auto").strip().lower()
    if not config.is_valid_llm_mode(normalized_mode):
        raise LLMError(
            code="invalid_model_mode",
            message=(
                "Pilihan model tidak dikenal. Gunakan 'auto', 'dattio', atau 'gemini'."
            ),
            status_code=422,
        )

    providers = config.llm_providers(normalized_mode)
    if not providers:
        if normalized_mode in {"dattio", "deepseek", "primary"}:
            detail = "LLM_API_KEY (Dattio AI) belum diisi."
        elif normalized_mode in {"gemini", "fallback"}:
            detail = "LLM_FALLBACK_API_KEY (Gemini) belum diisi."
        else:
            detail = "Isi LLM_API_KEY (dan opsional LLM_FALLBACK_API_KEY) di file .env layanan AI."
        raise LLMError(
            code="ai_not_configured",
            message=f"Model yang dipilih belum dikonfigurasi. {detail}",
            status_code=503,
        )

    temp = config.LLM_TEMPERATURE if temperature is None else temperature
    tokens = config.LLM_MAX_TOKENS if max_tokens is None else max_tokens

    # Lewati kunci yang sedang cooldown (baru kena kuota/auth error).
    now = time.monotonic()
    candidates = [item for item in providers if not _is_cooling(item, now)]
    if not candidates:
        raise LLMError(
            code="ai_quota_exceeded",
            message=(
                "Semua kunci layanan AI sedang mencapai batas kuota atau tidak valid. "
                "Silakan coba lagi beberapa saat lagi."
            ),
            status_code=503,
            provider=providers[0]["model"],
        )
    providers = candidates

    failures: list[_ProviderFailure] = []
    deadline_at = time.monotonic() + deadline if deadline else None
    for provider in providers:
        call_timeout = timeout
        if deadline_at is not None:
            remaining = deadline_at - time.monotonic()
            if remaining <= 1:
                failures.append(
                    _ProviderFailure(
                        code="ai_timeout",
                        message="Layanan AI terlalu lama merespons. Silakan coba lagi.",
                        status_code=504,
                        provider=provider["model"],
                    )
                )
                break
            call_timeout = min(remaining, timeout or remaining)
        try:
            result = await _call_provider(provider, messages, temp, tokens, call_timeout)
            _clear_cooldown(provider)
            return result
        except httpx.TimeoutException:
            failures.append(
                _ProviderFailure(
                    code="ai_timeout",
                    message="Layanan AI terlalu lama merespons. Silakan coba lagi.",
                    status_code=504,
                    provider=provider["model"],
                )
            )
        except httpx.HTTPError:
            failures.append(
                _ProviderFailure(
                    code="ai_upstream_error",
                    message="Layanan AI tidak dapat dihubungi. Silakan coba lagi beberapa saat lagi.",
                    status_code=502,
                    provider=provider["model"],
                )
            )
        except _ProviderFailure as failure:
            if failure.code in {"ai_quota_exceeded", "ai_auth_error"}:
                _mark_cooldown(provider)
            failures.append(failure)

    # Urutan prioritas pesan: kuota > timeout > error lain.
    chosen = failures[-1]
    for candidate in failures:
        if candidate.code == "ai_quota_exceeded":
            chosen = candidate
            break
    else:
        for candidate in failures:
            if candidate.code == "ai_timeout":
                chosen = candidate
                break
    raise LLMError(
        code=chosen.code,
        message=chosen.message,
        status_code=chosen.status_code,
        provider=chosen.provider,
    )
