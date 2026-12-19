"""Embedding lokal: sentence-transformers (utama) dengan fallback hashing offline."""

from __future__ import annotations

import logging
import threading
from typing import Iterable

import numpy as np

from .. import config

logger = logging.getLogger(__name__)

HASHING_DIM = 384


class Embedder:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._backend: str | None = None
        self._st_model = None
        self._hasher = None
        self._dim = HASHING_DIM

    def _init_hashing(self) -> None:
        from sklearn.feature_extraction.text import HashingVectorizer

        self._hasher = HashingVectorizer(
            n_features=HASHING_DIM,
            analyzer="char_wb",
            ngram_range=(2, 4),
            alternate_sign=True,
            norm="l2",
        )
        self._dim = HASHING_DIM
        self._backend = "hashing"

    def _init_sentence_transformers(self) -> bool:
        try:
            from sentence_transformers import SentenceTransformer

            self._st_model = SentenceTransformer(config.EMBEDDING_MODEL)
            if hasattr(self._st_model, "get_embedding_dimension"):
                self._dim = int(self._st_model.get_embedding_dimension())
            else:  # kompatibilitas sentence-transformers versi lama
                self._dim = int(self._st_model.get_sentence_embedding_dimension())
            self._backend = "sentence-transformers"
            return True
        except Exception as exc:  # model belum terunduh / library tidak tersedia
            logger.warning(
                "Gagal memuat embedding sentence-transformers (%s): %s",
                config.EMBEDDING_MODEL,
                exc,
            )
            return False

    def _ensure_backend(self) -> None:
        if self._backend is not None:
            return
        with self._lock:
            if self._backend is not None:
                return
            choice = config.EMBEDDING_BACKEND
            if choice == "hashing":
                self._init_hashing()
                return
            if choice in {"sentence-transformers", "st"}:
                if not self._init_sentence_transformers():
                    raise RuntimeError(
                        "EMBEDDING_BACKEND=sentence-transformers tetapi model gagal dimuat."
                    )
                return
            # auto
            if not self._init_sentence_transformers():
                self._init_hashing()

    @property
    def backend(self) -> str:
        self._ensure_backend()
        return str(self._backend)

    @property
    def dimension(self) -> int:
        self._ensure_backend()
        return self._dim

    def _embed_hashing(self, texts: list[str]) -> list[list[float]]:
        matrix = self._hasher.transform(texts)
        return matrix.toarray().astype("float32").tolist()

    def embed_documents(self, texts: Iterable[str]) -> list[list[float]]:
        items = [str(text) for text in texts]
        if not items:
            return []
        self._ensure_backend()
        if self._backend == "hashing":
            return self._embed_hashing(items)
        prefixed = [f"passage: {text}" for text in items]
        vectors = self._st_model.encode(
            prefixed, normalize_embeddings=True, show_progress_bar=False
        )
        return np.asarray(vectors, dtype="float32").tolist()

    @staticmethod
    def to_vector_literal(values: Iterable[float]) -> str:
        """Representasi teks aman untuk parameter `%s::vector` PostgreSQL/pgvector."""
        return "[" + ",".join(f"{float(value):.7f}" for value in values) + "]"

    def embed_query(self, text: str) -> list[float]:
        self._ensure_backend()
        if self._backend == "hashing":
            return self._embed_hashing([str(text)])[0]
        vector = self._st_model.encode(
            [f"query: {text}"], normalize_embeddings=True, show_progress_bar=False
        )
        return np.asarray(vector, dtype="float32")[0].tolist()


embedder = Embedder()
