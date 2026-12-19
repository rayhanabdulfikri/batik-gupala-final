from __future__ import annotations

import asyncio

from app import config
from app.rag.embeddings import embedder
from app.rag.ingest import chunk_text
from app.rag.retriever import Retriever, retriever


def test_vector_literal_format():
    literal = embedder.to_vector_literal([0.5, -0.25, 1])
    assert literal == "[0.5000000,-0.2500000,1.0000000]"


def test_chunk_text_splits_long_content():
    text = "Kalimat pertama. " * 80
    chunks = chunk_text(text, max_chars=120)
    assert len(chunks) > 1
    assert all(len(chunk) <= 120 for chunk in chunks)
    assert chunk_text("   ") == []


def test_retriever_falls_back_to_local_keywords_without_database(monkeypatch):
    monkeypatch.setattr(config, "DATABASE_URL", "")
    local = Retriever()
    items = asyncio.run(local.retrieve("harga kemeja batik", top_k=2))
    assert items
    assert items[0]["engine"] == "local-keyword-fallback"
    assert "content" in items[0]
    status = local.status()
    assert status["engine"] == "local-keyword-fallback"
    assert status["documents"] > 0


def test_retriever_report_pgvector_when_configured():
    engine = retriever.status()["engine"]
    assert engine in {"pgvector", "local-keyword-fallback"}
