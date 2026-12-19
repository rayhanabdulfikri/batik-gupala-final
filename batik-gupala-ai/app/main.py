from __future__ import annotations

import logging
import secrets
from pathlib import Path

from fastapi import Depends, FastAPI, Path as PathParam, Query, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, RedirectResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from . import config
from .chat import process_chat
from .errors import ApiError
from .insights import generate_insight
from .intent.service import ModelNotReady, intent_service
from .llm import LLMError
from .rag.retriever import retriever
from .schemas import ChatRequest, InsightRequest, IntentRequest, SentimentRequest
from .sentiment.service import sentiment_service
from . import history

logger = logging.getLogger("batik_gupala_ai")

STATIC_DIR = Path(__file__).resolve().parent / "static"


def _success(data) -> dict:
    return {"status": "success", "data": data}


def _failure(code: str, message: str, errors: list[dict] | None = None) -> dict:
    payload = {"status": "fail", "code": code, "message": message}
    if errors:
        payload["errors"] = errors
    return payload


app = FastAPI(
    title="Batik Gupala AI Service",
    version="1.0.0",
    description=(
        "Layanan Gen AI Batik Gupala: asisten bisnis internal untuk pemilik/pengguna dashboard "
        "(klasifikasi intent, chatbot RAG atas data bisnis, AI Insight generatif, dan analisis "
        "sentimen ulasan). Diakses oleh backend Express melalui endpoint /api/v1/* (bukan langsung "
        "dari frontend) dan hanya untuk pengguna dashboard yang sudah login. "
        "UI chat lokal untuk uji coba tersedia di /chat-ui."
    ),
    docs_url="/docs",
    redoc_url=None,
    openapi_url="/openapi.json",
)

if config.CORS_ORIGINS:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=config.CORS_ORIGINS,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

# ---------------- UI chat lokal ----------------


@app.get("/", include_in_schema=False)
async def root() -> RedirectResponse:
    return RedirectResponse("/chat-ui")


@app.get("/chat-ui", include_in_schema=False)
async def chat_ui() -> FileResponse:
    """UI chat lokal untuk uji coba asisten bisnis (hanya untuk development/demo)."""
    return FileResponse(STATIC_DIR / "chat_ui.html")


# ---------------- Exception handlers ----------------


@app.exception_handler(ApiError)
async def handle_api_error(_: Request, exc: ApiError) -> JSONResponse:
    return JSONResponse(
        status_code=exc.status_code,
        content=_failure(exc.code, exc.message, exc.errors),
    )


@app.exception_handler(RequestValidationError)
async def handle_validation_error(_: Request, exc: RequestValidationError) -> JSONResponse:
    errors = []
    for error in exc.errors():
        location = [str(part) for part in error.get("loc", []) if part != "body"]
        errors.append(
            {
                "field": ".".join(location) or "body",
                "message": error.get("msg", "Nilai tidak valid"),
            }
        )
    return JSONResponse(
        status_code=422,
        content=_failure(
            "validation_error",
            "Input tidak valid. Periksa kembali data yang dikirim.",
            errors,
        ),
    )


@app.exception_handler(ModelNotReady)
async def handle_model_not_ready(_: Request, exc: ModelNotReady) -> JSONResponse:
    return JSONResponse(
        status_code=503,
        content=_failure(
            "model_not_ready",
            f"{exc.model_name} belum tersedia. {exc.instructions}",
        ),
    )


@app.exception_handler(LLMError)
async def handle_llm_error(_: Request, exc: LLMError) -> JSONResponse:
    return JSONResponse(
        status_code=exc.status_code,
        content=_failure(exc.code, exc.message),
    )


@app.exception_handler(StarletteHTTPException)
async def handle_http_error(_: Request, exc: StarletteHTTPException) -> JSONResponse:
    return JSONResponse(
        status_code=exc.status_code,
        content=_failure("http_error", str(exc.detail)),
    )


@app.exception_handler(Exception)
async def handle_unexpected_error(_: Request, exc: Exception) -> JSONResponse:
    logger.exception("Unhandled error: %s", exc)
    return JSONResponse(
        status_code=500,
        content=_failure(
            "internal_error",
            "Terjadi kesalahan pada layanan AI. Silakan coba lagi beberapa saat lagi.",
        ),
    )


# ---------------- Auth antar-layanan ----------------


async def verify_internal_key(request: Request) -> None:
    if not config.AI_SERVICE_KEY:
        return
    provided = request.headers.get("X-Internal-Key", "")
    if not provided:
        authorization = request.headers.get("Authorization", "")
        if authorization.lower().startswith("bearer "):
            provided = authorization[7:].strip()
    if not provided or not secrets.compare_digest(provided, config.AI_SERVICE_KEY):
        raise ApiError(
            status_code=401,
            code="unauthorized",
            message="Akses layanan AI ditolak: header X-Internal-Key tidak valid.",
        )


# ---------------- Endpoints ----------------


@app.get("/health", tags=["Sistem"])
async def health() -> dict:
    providers = config.llm_providers()
    return _success(
        {
            "status": "ok",
            "service": "batik-gupala-ai",
            "version": "1.0.0",
            "components": {
                "intentModel": config.INTENT_MODEL_PATH.exists(),
                "sentimentModel": config.SENTIMENT_MODEL_PATH.exists(),
                "rag": retriever.status(),
                "embeddingBackend": config.EMBEDDING_BACKEND,
                "llmConfigured": bool(providers),
                "llmModels": [provider["model"] for provider in providers],
                "extractiveFallback": config.ALLOW_EXTRACTIVE_FALLBACK,
            },
        }
    )


@app.post("/intent", tags=["Model AI"], dependencies=[Depends(verify_internal_key)])
async def classify_intent(payload: IntentRequest) -> dict:
    """Klasifikasi intent pertanyaan bisnis internal pemilik/pengguna dashboard."""
    return _success(intent_service.predict(payload.text))


@app.post("/sentiment", tags=["Model AI"], dependencies=[Depends(verify_internal_key)])
async def classify_sentiment(payload: SentimentRequest) -> dict:
    """Klasifikasi sentimen ulasan pelanggan (positif / negatif)."""
    return _success(sentiment_service.predict(payload.text))


@app.post("/chat", tags=["Gen AI"], dependencies=[Depends(verify_internal_key)])
async def chat(payload: ChatRequest) -> dict:
    """Chatbot asisten bisnis internal: intent -> routing -> RAG+data live -> LLM -> riwayat."""
    return _success(
        await process_chat(
            payload.text,
            top_k=payload.top_k,
            model_mode=payload.model,
            session_id=payload.session_id,
        )
    )


@app.post("/insights", tags=["Gen AI"], dependencies=[Depends(verify_internal_key)])
async def insights(payload: InsightRequest) -> dict:
    """Narasi AI Insight dari angka yang sudah dihitung backend."""
    return _success(await generate_insight(payload))


@app.get("/history/chat", tags=["Riwayat"], dependencies=[Depends(verify_internal_key)])
async def chat_history(limit: int = Query(default=20, ge=1, le=100)) -> dict:
    return _success(history.list_chat(limit))


@app.get(
    "/history/chat/{session_id}",
    tags=["Riwayat"],
    dependencies=[Depends(verify_internal_key)],
)
async def chat_session_history(
    session_id: str = PathParam(
        min_length=1, max_length=64, pattern="^[A-Za-z0-9._-]+$"
    ),
    limit: int = Query(default=50, ge=1, le=200),
) -> dict:
    """Riwayat percakapan satu sesi chat (urut kronologis) untuk pemulihan widget."""
    return _success(history.list_session(session_id, limit))


@app.delete(
    "/history/chat/{session_id}",
    tags=["Riwayat"],
    dependencies=[Depends(verify_internal_key)],
)
async def chat_session_delete(
    session_id: str = PathParam(
        min_length=1, max_length=64, pattern="^[A-Za-z0-9._-]+$"
    ),
) -> dict:
    """Hapus riwayat satu sesi chat (dipakai tombol mulai percakapan baru)."""
    deleted = history.delete_session(session_id)
    return _success({"sessionId": session_id, "deleted": deleted})


@app.get("/history/insights", tags=["Riwayat"], dependencies=[Depends(verify_internal_key)])
async def insight_history(limit: int = Query(default=20, ge=1, le=100)) -> dict:
    return _success(history.list_insights(limit))
