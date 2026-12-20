"""Test rotasi beberapa API key Gemini: daftar provider, pindah kunci, dan cooldown."""

from __future__ import annotations

import asyncio

import pytest

from app import config
from app import llm as llm_module


@pytest.fixture(autouse=True)
def _isolate(monkeypatch):
    """Mulai tiap test dengan konfigurasi kunci bersih dan cooldown kosong."""
    monkeypatch.setattr(config, "LLM_API_KEY", "key-1")
    monkeypatch.setattr(config, "LLM_API_KEYS", [])
    monkeypatch.setattr(config, "LLM_FALLBACK_API_KEY", "")
    monkeypatch.setattr(config, "LLM_FALLBACK_API_KEYS", [])
    monkeypatch.setattr(llm_module, "_key_cooldowns", {})


def _messages():
    return [{"role": "user", "content": "halo"}]


def test_parse_keys_accepts_comma_semicolon_and_newline():
    """Pemisah koma, titik koma, dan baris baru diterima; spasi & entri kosong dibuang."""
    raw = " key-a , key-b;key-c\nkey-d\n\n  "
    assert config._parse_keys(raw) == ["key-a", "key-b", "key-c", "key-d"]
    assert config._parse_keys("") == []
    assert config._parse_keys("  , ; ") == []


def test_invalid_key_gets_cooldown_and_is_skipped(monkeypatch):
    """Kunci yang ditolak (401/403) di-cooldown sehingga request berikutnya melewatinya."""
    monkeypatch.setattr(config, "LLM_API_KEYS", ["key-2"])
    calls: list[str] = []

    async def fake_call(provider, messages, temperature, max_tokens, timeout=None):
        calls.append(provider["key_ref"])
        if provider["key_ref"] == "primary:0":
            raise llm_module._ProviderFailure(
                code="ai_auth_error",
                message="kunci ditolak",
                status_code=502,
                provider=provider["model"],
            )
        return {
            "content": "Halo",
            "model": provider["model"],
            "provider": provider["name"],
            "usage": None,
        }

    monkeypatch.setattr(llm_module, "_call_provider", fake_call)
    first = asyncio.run(llm_module.chat_completion(_messages()))
    assert calls == ["primary:0", "primary:1"]
    assert first["provider"] == "primary"

    calls.clear()
    asyncio.run(llm_module.chat_completion(_messages()))
    assert calls == ["primary:1"]


def test_multiple_keys_expand_into_separate_providers(monkeypatch):
    """LLM_API_KEYS ditambah LLM_API_KEY menjadi entri terpisah, duplikat dibuang."""
    monkeypatch.setattr(config, "LLM_API_KEYS", ["key-2", "key-1", "key-3", ""])
    providers = config.llm_providers("auto")
    assert [p["api_key"] for p in providers] == ["key-1", "key-2", "key-3"]
    assert all(p["name"] == "primary" for p in providers)
    assert [p["key_ref"] for p in providers] == ["primary:0", "primary:1", "primary:2"]
    assert len({p["model"] for p in providers}) == 1


def test_fallback_keys_only_used_in_gemini_mode(monkeypatch):
    """LLM_FALLBACK_API_KEYS menjadi kunci cadangan pada mode gemini."""
    monkeypatch.setattr(config, "LLM_FALLBACK_API_KEY", "fb-1")
    monkeypatch.setattr(config, "LLM_FALLBACK_API_KEYS", ["fb-2"])
    auto = config.llm_providers("auto")
    gemini = config.llm_providers("gemini")
    assert [p["api_key"] for p in auto if p["name"] == "fallback"] == ["fb-1", "fb-2"]
    assert [p["api_key"] for p in gemini] == ["fb-1", "fb-2"]


def test_quota_on_first_key_rotates_to_second_key(monkeypatch):
    """Kunci pertama kena kuota -> langsung pakai kunci kedua, hasil tetap 'primary'."""
    monkeypatch.setattr(config, "LLM_API_KEYS", ["key-2"])
    calls: list[str] = []

    async def fake_call(provider, messages, temperature, max_tokens, timeout=None):
        calls.append(provider["key_ref"])
        if provider["key_ref"] == "primary:0":
            raise llm_module._ProviderFailure(
                code="ai_quota_exceeded",
                message="kuota habis",
                status_code=503,
                provider=provider["model"],
            )
        return {
            "content": "Halo",
            "model": provider["model"],
            "provider": provider["name"],
            "usage": None,
        }

    monkeypatch.setattr(llm_module, "_call_provider", fake_call)
    result = asyncio.run(llm_module.chat_completion(_messages()))
    assert calls == ["primary:0", "primary:1"]
    assert result["provider"] == "primary"

    # Request berikutnya tidak mencoba kunci yang sudah cooldown.
    calls.clear()
    asyncio.run(llm_module.chat_completion(_messages()))
    assert calls == ["primary:1"]


def test_all_keys_cooling_returns_quota_error_without_calling_api(monkeypatch):
    """Jika semua kunci sedang cooldown, tidak ada panggilan jaringan dan pesan jelas."""
    calls: list[str] = []

    async def fake_call(provider, messages, temperature, max_tokens, timeout=None):
        calls.append(provider["key_ref"])
        raise AssertionError("tidak boleh dipanggil")

    monkeypatch.setattr(llm_module, "_call_provider", fake_call)
    monkeypatch.setattr(
        llm_module, "_key_cooldowns", {"primary:0": float("inf")}
    )
    with pytest.raises(llm_module.LLMError) as exc_info:
        asyncio.run(llm_module.chat_completion(_messages()))
    assert exc_info.value.code == "ai_quota_exceeded"
    assert exc_info.value.status_code == 503
    assert calls == []
