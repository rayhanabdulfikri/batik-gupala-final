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


def _parse_keys(raw: str) -> list[str]:
    """Pecah daftar API key dipisah koma (atau titik koma/baris baru)."""
    normalized = raw.replace(";", ",").replace("\n", ",")
    return [item.strip() for item in normalized.split(",") if item.strip()]


# Kunci tambahan untuk provider utama (rotasi saat kuota/limit habis).
# Contoh: LLM_API_KEYS=AQ.xxx,AQ.yyy,AQ.zzz (maksimal 10 kunci disarankan).
LLM_API_KEYS = _parse_keys(os.getenv("LLM_API_KEYS", ""))
# Lama (detik) kunci yang terkena kuota/auth error dilewati sebelum dicoba lagi.
LLM_KEY_COOLDOWN_SECONDS = float(os.getenv("LLM_KEY_COOLDOWN_SECONDS", "900"))

LLM_FALLBACK_BASE_URL = os.getenv(
    "LLM_FALLBACK_BASE_URL",
    "https://generativelanguage.googleapis.com/v1beta/openai",
).rstrip("/")
LLM_FALLBACK_API_KEY = os.getenv("LLM_FALLBACK_API_KEY", "").strip()
LLM_FALLBACK_API_KEYS = _parse_keys(os.getenv("LLM_FALLBACK_API_KEYS", ""))
LLM_FALLBACK_MODEL = os.getenv("LLM_FALLBACK_MODEL", "gemini-3.5-flash-lite").strip()

LLM_TEMPERATURE = float(os.getenv("LLM_TEMPERATURE", "0.2"))
LLM_MAX_TOKENS = int(os.getenv("LLM_MAX_TOKENS", "512"))
LLM_TIMEOUT_SECONDS = float(os.getenv("LLM_TIMEOUT_SECONDS", "25"))
# Opsional: tingkat penalaran model Gemini 3.x (none/minimal/low/medium/high).
# Kosong = parameter tidak dikirim. Model berthinking menghabiskan max_tokens untuk
# penalaran sehingga jawaban bisa terpotong; "none"/"minimal" membuatnya utuh & cepat.
LLM_REASONING_EFFORT = os.getenv("LLM_REASONING_EFFORT", "").strip().lower()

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


def _provider_entries(
    name: str,
    base_url: str,
    model: str,
    keys: list[str],
) -> list[dict]:
    """Satu entri provider per API key unik, agar bisa dirotasi saat kuota habis."""
    entries: list[dict] = []
    seen: set[str] = set()
    for key in keys:
        key = (key or "").strip()
        if not key or key in seen:
            continue
        seen.add(key)
        index = len(entries)
        entries.append(
            {
                "name": name,
                "base_url": base_url,
                "api_key": key,
                "model": model,
                "key_index": index,
                "key_ref": f"{name}:{index}",
            }
        )
    return entries


def llm_providers(mode: str | None = None) -> list[dict]:
    """Daftar provider LLM yang terkonfigurasi sesuai mode.

    mode: None/"auto" = utama lalu cadangan; "dattio"/"deepseek" = Dattio AI saja;
    "gemini" = Gemini saja.

    Bila LLM_API_KEYS / LLM_FALLBACK_API_KEYS diisi, tiap kunci menjadi entri
    terpisah dengan model yang sama sehingga layanan dapat berpindah kunci
    ketika satu kunci mencapai batas kuota.
    """
    providers: list[dict] = []
    providers.extend(
        _provider_entries("primary", LLM_BASE_URL, LLM_MODEL, [LLM_API_KEY, *LLM_API_KEYS])
    )
    providers.extend(
        _provider_entries(
            "fallback",
            LLM_FALLBACK_BASE_URL,
            LLM_FALLBACK_MODEL,
            [LLM_FALLBACK_API_KEY, *LLM_FALLBACK_API_KEYS],
        )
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
