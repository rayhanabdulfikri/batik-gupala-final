import os
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")


def _as_bool(value: str, default: bool = False) -> bool:
    if value is None:
        return default
    return value.strip().lower() in {"1", "true", "yes", "on"}


DATA_DIR = BASE_DIR / "data"
RAW_DIR = DATA_DIR / "raw"
PROCESSED_DIR = DATA_DIR / "processed"
KNOWLEDGE_DIR = DATA_DIR / "knowledge"
MODELS_DIR = DATA_DIR / "models"
REPORTS_DIR = BASE_DIR / "reports"

# ---- LLM ----
LLM_BASE_URL = os.getenv("LLM_BASE_URL", "https://api.dattioai.com/v1").rstrip("/")
LLM_API_KEY = os.getenv("LLM_API_KEY", "").strip()
LLM_MODEL = os.getenv("LLM_MODEL", "deepseek-v4-pro").strip()

LLM_FALLBACK_BASE_URL = os.getenv(
    "LLM_FALLBACK_BASE_URL",
    "https://generativelanguage.googleapis.com/v1beta/openai",
).rstrip("/")
LLM_FALLBACK_API_KEY = os.getenv("LLM_FALLBACK_API_KEY", "").strip()
LLM_FALLBACK_MODEL = os.getenv("LLM_FALLBACK_MODEL", "gemini-3.5-flash-lite").strip()

LLM_TEMPERATURE = float(os.getenv("LLM_TEMPERATURE", "0.2"))
LLM_MAX_TOKENS = int(os.getenv("LLM_MAX_TOKENS", "512"))
LLM_TIMEOUT_SECONDS = float(os.getenv("LLM_TIMEOUT_SECONDS", "25"))

# ---- Keamanan ----
AI_SERVICE_KEY = os.getenv("AI_SERVICE_KEY", "").strip()

# ---- PostgreSQL + pgvector (vector DB RAG) ----
# Database yang sama dengan Back-End Express (lihat batik-gupala-api/docker-compose.yml):
# postgres://postgres:postgres@localhost:5433/batik_gupala (dari host / Windows)
# postgres://postgres:postgres@postgres:5432/batik_gupala (dari container di network compose)
DATABASE_URL = os.getenv("DATABASE_URL", "").strip()
PGVECTOR_TABLE = "ai_knowledge_chunk"

# ---- Embedding & RAG ----
EMBEDDING_BACKEND = os.getenv("EMBEDDING_BACKEND", "auto").strip().lower()
EMBEDDING_MODEL = os.getenv("EMBEDDING_MODEL", "intfloat/multilingual-e5-small")
RAG_TOP_K = int(os.getenv("RAG_TOP_K", "4"))

# ---- Model artifacts ----
INTENT_MODEL_PATH = Path(
    os.getenv("INTENT_MODEL_PATH", str(MODELS_DIR / "intent_model.joblib"))
)
SENTIMENT_MODEL_PATH = Path(
    os.getenv("SENTIMENT_MODEL_PATH", str(MODELS_DIR / "sentiment_model.joblib"))
)

# ---- History / persistence ----
HISTORY_DB_PATH = Path(
    os.getenv("HISTORY_DB_PATH", str(DATA_DIR / "history" / "ai_history.db"))
)

# ---- Fallback ----
ALLOW_EXTRACTIVE_FALLBACK = _as_bool(os.getenv("ALLOW_EXTRACTIVE_FALLBACK", "true"), True)

# ---- CORS (opsional; layanan ini biasanya hanya dipanggil dari server Express) ----
CORS_ORIGINS = [
    origin.strip()
    for origin in os.getenv("CORS_ORIGINS", "").split(",")
    if origin.strip()
]


def llm_providers(mode: str | None = None) -> list[dict]:
    """Daftar provider LLM yang terkonfigurasi sesuai mode.

    mode: None/"auto" = utama lalu cadangan; "dattio"/"deepseek" = Dattio AI saja;
    "gemini" = Gemini saja.
    """
    providers: list[dict] = []
    if LLM_API_KEY:
        providers.append(
            {
                "name": "primary",
                "base_url": LLM_BASE_URL,
                "api_key": LLM_API_KEY,
                "model": LLM_MODEL,
            }
        )
    if LLM_FALLBACK_API_KEY:
        providers.append(
            {
                "name": "fallback",
                "base_url": LLM_FALLBACK_BASE_URL,
                "api_key": LLM_FALLBACK_API_KEY,
                "model": LLM_FALLBACK_MODEL,
            }
        )

    normalized = (mode or "auto").strip().lower()
    if normalized in {"auto", ""}:
        return providers
    if normalized in {"dattio", "deepseek", "primary"}:
        return [item for item in providers if item["name"] == "primary"]
    if normalized in {"gemini", "fallback"}:
        return [item for item in providers if item["name"] == "fallback"]
    return []


def is_valid_llm_mode(mode: str | None) -> bool:
    return (mode or "auto").strip().lower() in {
        "auto",
        "dattio",
        "deepseek",
        "primary",
        "gemini",
        "fallback",
    }
