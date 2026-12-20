from __future__ import annotations

import asyncio
import json
from pathlib import Path

import httpx
import pytest
from fastapi.testclient import TestClient

from app import config
from app import llm as llm_module
from app.main import app
from app.prompts.chat import OWNER_REFUSAL_MESSAGE

ROOT = Path(__file__).resolve().parent.parent
OOS_PATH = ROOT / "tests" / "oos_questions.json"

client = TestClient(app)


@pytest.fixture(autouse=True)
def _isolate_settings(monkeypatch):
    """Pastikan test tidak memakai API key / secret asli dari .env."""
    monkeypatch.setattr(config, "LLM_API_KEY", "")
    monkeypatch.setattr(config, "LLM_API_KEYS", [])
    monkeypatch.setattr(config, "LLM_FALLBACK_API_KEY", "")
    monkeypatch.setattr(config, "LLM_FALLBACK_API_KEYS", [])
    monkeypatch.setattr(config, "AI_SERVICE_KEY", "")
    monkeypatch.setattr(llm_module, "_key_cooldowns", {})


def test_health_reports_components():
    response = client.get("/health")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "success"
    data = body["data"]
    assert data["status"] == "ok"
    assert data["components"]["intentModel"] is True
    assert data["components"]["sentimentModel"] is True
    assert data["components"]["rag"]["engine"] in {"pgvector", "local-keyword-fallback"}
    assert data["components"]["rag"]["documents"] > 0
    assert data["components"]["llmConfigured"] is False


def test_openapi_and_docs_available():
    docs = client.get("/docs")
    assert docs.status_code == 200
    schema = client.get("/openapi.json").json()
    for path in ("/chat", "/intent", "/sentiment", "/insights", "/health"):
        assert path in schema["paths"]
    assert "/escalations" not in schema["paths"]


def test_local_chat_widget_available():
    page = client.get("/chat-ui")
    assert page.status_code == 200
    assert "Asisten Bisnis Batik Gupala" in page.text
    assert "widget" in page.text
    root = client.get("/", follow_redirects=False)
    assert root.status_code in (302, 307)
    assert root.headers["location"] == "/chat-ui"


def test_chat_rejects_unknown_model_mode():
    response = client.post(
        "/chat", json={"text": "Berapa penjualan November 2026?", "model": "unknown"}
    )
    assert response.status_code == 422


def test_llm_provider_mode_selection(monkeypatch):
    monkeypatch.setattr(config, "LLM_API_KEY", "key-primary")
    monkeypatch.setattr(config, "LLM_FALLBACK_API_KEY", "key-fallback")
    monkeypatch.setattr(config, "LLM_MODEL", "deepseek-v4-pro")
    monkeypatch.setattr(config, "LLM_FALLBACK_MODEL", "gemini-3.5-flash-lite")
    assert [p["name"] for p in config.llm_providers("auto")] == ["primary", "fallback"]
    assert [p["model"] for p in config.llm_providers("dattio")] == ["deepseek-v4-pro"]
    assert [p["model"] for p in config.llm_providers("gemini")] == ["gemini-3.5-flash-lite"]


def test_intent_product_question():
    response = client.post(
        "/intent", json={"text": "Berapa harga kemeja batik motif Martanda Rentesan?"}
    )
    assert response.status_code == 200
    data = response.json()["data"]
    assert data["intent"] == "tanya_produk"
    assert 0 < data["confidence"] <= 1
    assert set(data["scores"]) == {
        "tanya_produk",
        "tanya_penjualan",
        "tanya_pesanan",
        "tanya_keuangan",
        "di_luar_konteks",
    }


def test_intent_sales_question():
    response = client.post(
        "/intent", json={"text": "Berapa penjualan bulan November 2026?"}
    )
    assert response.status_code == 200
    data = response.json()["data"]
    assert data["intent"] == "tanya_penjualan"


def test_business_keywords_rescue_question_from_oos():
    from app.chat import _fallback_business_intent

    assert (
        _fallback_business_intent("tolong berikan revenue tanggal 11 november")
        == "tanya_penjualan"
    )
    assert _fallback_business_intent("berapa biaya admin platform oktober") == "tanya_keuangan"
    assert _fallback_business_intent("Bagaimana cara membuat kue brownies?") is None


def test_sentiment_positive_and_negative():
    positive = client.post(
        "/sentiment",
        json={"text": "Bahannya adem dan jahitannya rapi, saya puas banget belanja di sini."},
    )
    assert positive.status_code == 200
    assert positive.json()["data"]["label"] == "positif"

    negative = client.post(
        "/sentiment",
        json={"text": "Barang rusak saat diterima, jahitan lepas dan penjual lambat merespons."},
    )
    assert negative.status_code == 200
    assert negative.json()["data"]["label"] == "negatif"


def test_validation_error_uses_clear_format():
    response = client.post("/chat", json={"text": "a"})
    assert response.status_code == 422
    body = response.json()
    assert body["status"] == "fail"
    assert body["code"] == "validation_error"
    assert body["message"] == "Input tidak valid. Periksa kembali data yang dikirim."
    assert body["errors"][0]["field"] == "text"


def test_validation_extra_field_rejected_for_insight():
    response = client.post("/insights", json={"focus": "summary"})
    assert response.status_code == 422
    assert response.json()["code"] == "validation_error"


def test_chat_oos_questions_refused_without_llm():
    questions = json.loads(OOS_PATH.read_text(encoding="utf-8"))
    assert len(questions) >= 10
    for item in questions:
        response = client.post("/chat", json={"text": item["question"]})
        assert response.status_code == 200, item
        data = response.json()["data"]
        assert data["intent"] == "di_luar_konteks", item
        assert data["route"] == "tolak_di_luar_konteks", item
        assert data["answer"] == OWNER_REFUSAL_MESSAGE, item
        assert data["sources"] == [], item
        assert data["provider"] == "local"
        assert data["degraded"] is False


def test_chat_in_scope_uses_rag_and_extractive_fallback():
    response = client.post(
        "/chat", json={"text": "Berapa penjualan bulan November 2026?"}
    )
    assert response.status_code == 200
    data = response.json()["data"]
    assert data["intent"] == "tanya_penjualan"
    assert data["route"] == "rag_penjualan"
    assert data["model"] == "extractive-fallback"
    assert data["degraded"] is True
    assert data["sources"], "RAG seharusnya mengembalikan konteks bisnis"
    assert any(str(item["id"]).startswith("bisnis-penjualan-2026-11") for item in data["sources"])
    # Fakta live database (omzet/revenue) diutamakan di atas ringkasan statis.
    assert any(str(item["id"]).startswith("live-") for item in data["sources"])
    assert "omzet" in data["answer"].lower()
    assert "Rp" in data["answer"]
    assert "November" in data["answer"]
    assert "mode ekstraktif" in data["notice"]


def test_chat_is_logged():
    response = client.post(
        "/chat", json={"text": "Berapa penjualan bulan November 2026?"}
    )
    assert response.status_code == 200
    data = response.json()["data"]
    assert "escalation" not in data

    history = client.get("/history/chat?limit=5").json()["data"]
    assert any(item["id"] == data["logId"] for item in history)


def test_insights_returns_clear_error_when_llm_not_configured():
    response = client.post(
        "/insights",
        json={
            "from": "2026-10-01",
            "to": "2026-10-31",
            "focus": "summary",
            "metrics": {"revenue": 1000000, "orders": 10},
        },
    )
    assert response.status_code == 503
    body = response.json()
    assert body["status"] == "fail"
    assert body["code"] == "ai_not_configured"
    assert "LLM_API_KEY" in body["message"]


def test_internal_key_protects_endpoints(monkeypatch):
    monkeypatch.setattr(config, "AI_SERVICE_KEY", "rahasia-internal")
    denied = client.post("/intent", json={"text": "harga kemeja batik berapa?"})
    assert denied.status_code == 401
    assert denied.json()["code"] == "unauthorized"

    allowed = client.post(
        "/intent",
        json={"text": "harga kemeja batik berapa?"},
        headers={"X-Internal-Key": "rahasia-internal"},
    )
    assert allowed.status_code == 200


def _messages():
    return [{"role": "user", "content": "halo"}]


def test_llm_timeout_error_is_clear(monkeypatch):
    monkeypatch.setattr(config, "LLM_API_KEY", "sk-test")
    monkeypatch.setattr(config, "LLM_FALLBACK_API_KEY", "")

    async def fake_call(provider, messages, temperature, max_tokens, timeout=None):
        raise httpx.TimeoutException("timeout")

    monkeypatch.setattr(llm_module, "_call_provider", fake_call)
    with pytest.raises(llm_module.LLMError) as exc_info:
        asyncio.run(llm_module.chat_completion(_messages()))
    assert exc_info.value.code == "ai_timeout"
    assert exc_info.value.status_code == 504
    assert "terlalu lama" in exc_info.value.message


def test_llm_quota_exceeded_error_is_clear_and_prioritized(monkeypatch):
    monkeypatch.setattr(config, "LLM_API_KEY", "sk-test")
    monkeypatch.setattr(config, "LLM_FALLBACK_API_KEY", "sk-fallback")

    async def fake_call(provider, messages, temperature, max_tokens, timeout=None):
        if provider["name"] == "primary":
            raise llm_module._ProviderFailure(
                code="ai_quota_exceeded",
                message="kuota habis",
                status_code=503,
                provider=provider["model"],
            )
        raise httpx.TimeoutException("timeout")

    monkeypatch.setattr(llm_module, "_call_provider", fake_call)
    with pytest.raises(llm_module.LLMError) as exc_info:
        asyncio.run(llm_module.chat_completion(_messages()))
    assert exc_info.value.code == "ai_quota_exceeded"
    assert exc_info.value.status_code == 503
    assert "kuota" in exc_info.value.message


def test_llm_fallback_used_when_primary_fails(monkeypatch):
    monkeypatch.setattr(config, "LLM_API_KEY", "sk-test")
    monkeypatch.setattr(config, "LLM_FALLBACK_API_KEY", "sk-fallback")

    calls: list[str] = []

    async def fake_call(provider, messages, temperature, max_tokens, timeout=None):
        calls.append(provider["name"])
        if provider["name"] == "primary":
            raise httpx.TimeoutException("timeout")
        return {
            "content": "Halo Kak, ada yang bisa dibantu?",
            "model": provider["model"],
            "provider": provider["name"],
            "usage": None,
        }

    monkeypatch.setattr(llm_module, "_call_provider", fake_call)
    result = asyncio.run(llm_module.chat_completion(_messages()))
    assert calls == ["primary", "fallback"]
    assert result["provider"] == "fallback"
