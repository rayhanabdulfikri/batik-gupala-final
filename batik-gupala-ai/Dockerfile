FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    HF_HOME=/app/data/models/huggingface

WORKDIR /app

# libgomp dibutuhkan scikit-learn / torch saat runtime.
RUN apt-get update \
    && apt-get install -y --no-install-recommends libgomp1 \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt ./
# Pasang PyTorch versi CPU lebih dulu agar pip tidak mengunduh paket CUDA
# (beberapa GB). sentence-transformers cukup berjalan di CPU.
RUN pip install --upgrade pip \
    && pip install --index-url https://download.pytorch.org/whl/cpu torch
RUN pip install -r requirements.txt

COPY . .

# Model & embedding RAG:
# - embedding disimpan di PostgreSQL/pgvector tabel ai_knowledge_chunk (butuh DATABASE_URL)
# - artefak model & SQLite riwayat dapat di-mount lewat volume, atau dibangun saat container start
#   dengan: python -m scripts.bootstrap (membutuhkan LLM key & PostgreSQL aktif).

EXPOSE 8000

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
