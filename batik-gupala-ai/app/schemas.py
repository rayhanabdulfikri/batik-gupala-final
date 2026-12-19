from datetime import date
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field


class IntentRequest(BaseModel):
    text: str = Field(
        min_length=2,
        max_length=1000,
        description="Pertanyaan pengguna dashboard (pemilik/staf) tentang bisnis Batik Gupala.",
        examples=["Berapa penjualan bulan November 2026?"],
    )


class SentimentRequest(BaseModel):
    text: str = Field(
        min_length=2,
        max_length=2000,
        description="Teks ulasan pelanggan yang akan diklasifikasi sentimennya.",
        examples=["Bahannya adem dan jahitannya rapi, puas banget belanja di sini."],
    )


class ChatRequest(BaseModel):
    text: str = Field(
        min_length=2,
        max_length=1000,
        description=(
            "Pertanyaan bisnis internal untuk Asisten Bisnis Batik Gupala "
            "(hanya pengguna dashboard yang sudah login)."
        ),
        examples=["Berapa penjualan bulan November 2026?"],
    )
    top_k: int | None = Field(
        default=None,
        ge=1,
        le=10,
        description="Jumlah potongan konteks RAG yang diambil (default dari konfigurasi).",
    )
    model: str = Field(
        default="auto",
        pattern="^(auto|dattio|deepseek|gemini|primary|fallback)$",
        description=(
            "Pilihan model untuk uji perbandingan: 'auto' (DeepSeek Dattio lalu Gemini "
            "sebagai cadangan), 'dattio'/'deepseek' (hanya Dattio AI), atau 'gemini' (hanya Gemini)."
        ),
        examples=["auto", "dattio", "gemini"],
    )
    session_id: str | None = Field(
        default=None,
        alias="sessionId",
        max_length=64,
        pattern="^[A-Za-z0-9._-]+$",
        description=(
            "ID sesi chat dari front-end. Dipakai untuk menyimpan riwayat dan "
            "mengirim beberapa percakapan terakhir sebagai memori ke model."
        ),
        examples=["8f14e45f-ea4f-4c1c-9f1e-2d3c4b5a6d7e"],
    )

    model_config = ConfigDict(populate_by_name=True)


class InsightRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True, extra="allow")

    from_: date | None = Field(
        default=None,
        alias="from",
        description="Tanggal awal periode (YYYY-MM-DD).",
        examples=["2026-10-01"],
    )
    to: date | None = Field(
        default=None,
        description="Tanggal akhir periode (YYYY-MM-DD).",
        examples=["2026-10-31"],
    )
    focus: Literal["summary", "product", "ads", "profit"] = Field(
        default="summary",
        description="Fokus narasi insight.",
    )
    metrics: dict[str, Any] = Field(
        ...,
        description=(
            "Angka yang SUDAH dihitung backend dari data dashboard. Model generatif "
            "hanya menarasikan angka ini dan tidak boleh mengarang nilai baru."
        ),
        examples=[
            {
                "revenue": 154537003,
                "orders": 842,
                "cancellationRate": 0.06,
                "topProduct": {"name": "Kemeja Batik Martanda", "revenue": 41250000},
                "profit": 38710000,
            }
        ],
    )
