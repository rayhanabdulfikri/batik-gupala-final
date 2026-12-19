"""Ingestion korpus pengetahuan Batik Gupala ke PostgreSQL + pgvector (chunking + embedding)."""

from __future__ import annotations

import json
import re
from typing import Any

from .. import config
from .embeddings import embedder

MAX_CHARS = 700
TABLE = config.PGVECTOR_TABLE
_SENTENCE_SPLIT = re.compile(r"(?<=[.!?])\s+")


def chunk_text(text: str, max_chars: int = MAX_CHARS) -> list[str]:
    normalized = " ".join(str(text).split())
    if not normalized:
        return []
    if len(normalized) <= max_chars:
        return [normalized]

    sentences = [part.strip() for part in _SENTENCE_SPLIT.split(normalized) if part.strip()]
    chunks: list[str] = []
    current = ""
    for sentence in sentences:
        candidate = f"{current} {sentence}".strip()
        if len(candidate) <= max_chars:
            current = candidate
        else:
            if current:
                chunks.append(current)
            if len(sentence) <= max_chars:
                current = sentence
            else:
                for start in range(0, len(sentence), max_chars):
                    chunks.append(sentence[start : start + max_chars])
                current = ""
    if current:
        chunks.append(current)
    return chunks


def load_documents() -> list[dict[str, Any]]:
    path = config.KNOWLEDGE_DIR / "gupala_kb.json"
    if not path.exists():
        raise FileNotFoundError(
            f"{path} belum ada. Jalankan `python -m scripts.build_knowledge_base` dulu."
        )
    with path.open(encoding="utf-8") as handle:
        return json.load(handle)


def _require_database_url() -> str:
    if not config.DATABASE_URL:
        raise RuntimeError(
            "DATABASE_URL belum diisi. Contoh: "
            "postgres://postgres:postgres@localhost:5433/batik_gupala"
        )
    return config.DATABASE_URL


def ingest(documents: list[dict[str, Any]] | None = None) -> dict[str, Any]:
    """Bangun ulang tabel chunk + embedding di PostgreSQL/pgvector (idempoten)."""
    try:
        import psycopg
    except ImportError as exc:  # pragma: no cover - tergantung environment
        raise RuntimeError(
            "Driver PostgreSQL belum terpasang. Jalankan `pip install -r requirements.txt`."
        ) from exc

    docs = documents if documents is not None else load_documents()
    rows: list[tuple[str, str, str, str, str, int, str]] = []

    for doc in docs:
        doc_id = str(doc["id"])
        for index, chunk in enumerate(chunk_text(doc.get("content", ""))):
            rows.append(
                (
                    f"{doc_id}#{index}",
                    doc_id,
                    str(doc.get("title", doc_id)),
                    str(doc.get("source", "knowledge_base")),
                    str(doc.get("topic", "umum")),
                    index,
                    chunk,
                )
            )

    if not rows:
        raise ValueError("Korpus pengetahuan kosong; tidak ada yang di-ingest.")

    texts = [row[6] for row in rows]
    embeddings = embedder.embed_documents(texts)
    dimension = len(embeddings[0])
    if dimension <= 0:
        raise RuntimeError("Embedding kosong; periksa konfigurasi EMBEDDING_BACKEND.")

    vector_rows = [
        row + (embedder.to_vector_literal(embedding),)
        for row, embedding in zip(rows, embeddings)
    ]

    with psycopg.connect(_require_database_url(), connect_timeout=5) as conn:
        with conn.cursor() as cur:
            cur.execute("CREATE EXTENSION IF NOT EXISTS vector")
            # Tabel khusus layanan AI dan dapat dibangun ulang dari gupala_kb.json.
            # DROP + CREATE memastikan dimensi vektor selalu cocok dengan model embedding.
            cur.execute(f"DROP TABLE IF EXISTS {TABLE}")
            cur.execute(
                f"""
                CREATE TABLE {TABLE} (
                    id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
                    chunk_id    text NOT NULL UNIQUE,
                    doc_id      text NOT NULL,
                    title       text NOT NULL,
                    source      text NOT NULL,
                    topic       text NOT NULL DEFAULT 'umum',
                    chunk_index integer NOT NULL DEFAULT 0,
                    content     text NOT NULL,
                    embedding   vector({int(dimension)}) NOT NULL,
                    ingested_at timestamptz NOT NULL DEFAULT now()
                )
                """
            )
            cur.execute(f"CREATE INDEX {TABLE}_doc_id_idx ON {TABLE} (doc_id)")
            cur.executemany(
                f"""
                INSERT INTO {TABLE}
                    (chunk_id, doc_id, title, source, topic, chunk_index, content, embedding)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s::vector)
                """,
                vector_rows,
            )

    return {
        "vector_store": "postgresql+pgvector",
        "table": TABLE,
        "dimension": dimension,
        "documents": len(docs),
        "chunks": len(rows),
        "embedding_backend": embedder.backend,
        "embedding_model": config.EMBEDDING_MODEL
        if embedder.backend == "sentence-transformers"
        else "hashing-char-ngram-384",
    }


def main() -> None:
    summary = ingest()
    print(json.dumps(summary, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
