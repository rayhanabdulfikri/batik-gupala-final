"""Bootstrap sekali jalan: dataset -> training model -> korpus -> pgvector."""

from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))


def main() -> None:
    print("== 1/6 Generate dataset intent ==")
    from training.generate_intent_dataset import generate_dataset

    generate_dataset()

    print("\n== 2/6 Training model intent ==")
    from training.train_intent import run as train_intent

    train_intent()

    print("\n== 3/6 Training model sentimen ==")
    from training.train_sentiment import run as train_sentiment

    train_sentiment()

    print("\n== 4/6 Susun ringkasan data bisnis ==")
    from scripts.build_business_snapshot import build as build_business_snapshot

    build_business_snapshot()

    print("\n== 5/6 Build korpus pengetahuan internal ==")
    from scripts.build_knowledge_base import build as build_knowledge_base

    build_knowledge_base()

    print("\n== 6/6 Ingest korpus ke PostgreSQL/pgvector ==")
    from app.rag.ingest import ingest

    summary = ingest()
    print(summary)
    print("\nBootstrap selesai. Jalankan: uvicorn app.main:app --reload --port 8000")


if __name__ == "__main__":
    main()
