"""Retriever RAG: PostgreSQL + pgvector, fallback pencarian kata kunci lokal."""

from __future__ import annotations

import asyncio
import json
import logging
from typing import Any

from .. import config
from ..preprocessing import clean_text
from .embeddings import embedder

logger = logging.getLogger(__name__)

TABLE = config.PGVECTOR_TABLE


class Retriever:
    def __init__(self) -> None:
        self._fallback_docs: list[dict[str, Any]] | None = None

    @staticmethod
    def _connect():
        if not config.DATABASE_URL:
            raise RuntimeError("DATABASE_URL belum diisi")
        import psycopg

        return psycopg.connect(config.DATABASE_URL, connect_timeout=3)

    def _retrieve_pgvector(self, query: str, top_k: int) -> list[dict[str, Any]]:
        vector = embedder.to_vector_literal(embedder.embed_query(query))
        with self._connect() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    f"""
                    SELECT chunk_id, doc_id, title, source, content,
                           1 - (embedding <=> %s::vector) AS score
                    FROM {TABLE}
                    ORDER BY embedding <=> %s::vector
                    LIMIT %s
                    """,
                    (vector, vector, int(top_k)),
                )
                rows = cur.fetchall()
        return [
            {
                "id": row[1],
                "chunkId": row[0],
                "title": row[2] or "Info Batik Gupala",
                "source": row[3] or "knowledge_base",
                "content": row[4],
                "score": round(float(row[5]), 4) if row[5] is not None else 0.0,
                "engine": "pgvector",
            }
            for row in rows
        ]

    def _load_fallback_docs(self) -> list[dict[str, Any]]:
        if self._fallback_docs is not None:
            return self._fallback_docs
        path = config.KNOWLEDGE_DIR / "gupala_kb.json"
        if path.exists():
            with path.open(encoding="utf-8") as handle:
                self._fallback_docs = json.load(handle)
        else:
            self._fallback_docs = []
        return self._fallback_docs

    def _retrieve_fallback(self, query: str, top_k: int) -> list[dict[str, Any]]:
        query_tokens = set(clean_text(query).split())
        if not query_tokens:
            return []
        scored: list[tuple[float, dict[str, Any]]] = []
        for doc in self._load_fallback_docs():
            haystack = f"{doc.get('title', '')} {doc.get('content', '')}"
            doc_tokens = set(clean_text(haystack).split())
            if not doc_tokens:
                continue
            overlap = len(query_tokens & doc_tokens)
            if overlap == 0:
                continue
            score = overlap / len(query_tokens)
            scored.append(
                (
                    score,
                    {
                        "id": doc.get("id"),
                        "title": doc.get("title", "Info Batik Gupala"),
                        "source": doc.get("source", "knowledge_base"),
                        "content": doc.get("content", ""),
                        "score": round(float(score), 4),
                        "engine": "local-keyword-fallback",
                    },
                )
            )
        scored.sort(key=lambda item: (-item[0], str(item[1].get("id"))))
        return [item for _, item in scored[:top_k]]

    async def retrieve(self, query: str, top_k: int | None = None) -> list[dict[str, Any]]:
        k = top_k or config.RAG_TOP_K
        try:
            items = await asyncio.to_thread(self._retrieve_pgvector, query, k)
            if items:
                return items
        except Exception as exc:
            logger.warning("Query pgvector gagal (%s); memakai fallback lokal.", exc)
        return await asyncio.to_thread(self._retrieve_fallback, query, k)

    def status(self) -> dict[str, Any]:
        try:
            with self._connect() as conn:
                with conn.cursor() as cur:
                    cur.execute(f"SELECT count(*) FROM {TABLE}")
                    count = int(cur.fetchone()[0])
            return {
                "engine": "pgvector",
                "table": TABLE,
                "documents": count,
            }
        except Exception as exc:
            logger.debug("Status pgvector tidak tersedia (%s); fallback lokal.", exc)
        return {
            "engine": "local-keyword-fallback",
            "table": None,
            "documents": len(self._load_fallback_docs()),
        }


retriever = Retriever()
