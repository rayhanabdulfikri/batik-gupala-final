"""Riwayat hasil layanan Gen AI internal (SQLite, stdlib)."""

from __future__ import annotations

import json
import sqlite3
import threading
from datetime import datetime, timezone
from typing import Any

from . import config

_LOCK = threading.Lock()

_SCHEMA = """
CREATE TABLE IF NOT EXISTS chat_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    created_at TEXT NOT NULL,
    question TEXT NOT NULL,
    intent TEXT,
    confidence REAL,
    route TEXT,
    answer TEXT,
    sources TEXT,
    model TEXT,
    provider TEXT,
    degraded INTEGER NOT NULL DEFAULT 0,
    latency_ms INTEGER
);
CREATE TABLE IF NOT EXISTS insight_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    created_at TEXT NOT NULL,
    focus TEXT,
    period_from TEXT,
    period_to TEXT,
    title TEXT,
    summary TEXT,
    bullets TEXT,
    model TEXT,
    provider TEXT
);
"""


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _connect() -> sqlite3.Connection:
    config.HISTORY_DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    connection = sqlite3.connect(config.HISTORY_DB_PATH)
    connection.row_factory = sqlite3.Row
    return connection


def init_db() -> None:
    with _LOCK, _connect() as connection:
        connection.executescript(_SCHEMA)


def _row_to_dict(row: sqlite3.Row) -> dict[str, Any]:
    item = dict(row)
    if "sources" in item and item["sources"]:
        try:
            item["sources"] = json.loads(item["sources"])
        except ValueError:
            pass
    if "bullets" in item and item["bullets"]:
        try:
            item["bullets"] = json.loads(item["bullets"])
        except ValueError:
            pass
    if "degraded" in item:
        item["degraded"] = bool(item["degraded"])
    return item


def save_chat(
    *,
    question: str,
    intent: str,
    confidence: float,
    route: str,
    answer: str,
    sources: list[dict],
    model: str,
    provider: str,
    degraded: bool,
    latency_ms: int,
) -> int:
    init_db()
    with _LOCK, _connect() as connection:
        cursor = connection.execute(
            """
            INSERT INTO chat_log
                (created_at, question, intent, confidence, route, answer, sources,
                 model, provider, degraded, latency_ms)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                _now(),
                question,
                intent,
                confidence,
                route,
                answer,
                json.dumps(sources, ensure_ascii=False),
                model,
                provider,
                int(degraded),
                latency_ms,
            ),
        )
        return int(cursor.lastrowid)


def save_insight(
    *,
    focus: str,
    period_from: str | None,
    period_to: str | None,
    title: str,
    summary: str,
    bullets: list[str],
    model: str,
    provider: str,
) -> tuple[int, str]:
    init_db()
    created_at = _now()
    with _LOCK, _connect() as connection:
        cursor = connection.execute(
            """
            INSERT INTO insight_log
                (created_at, focus, period_from, period_to, title, summary, bullets, model, provider)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                created_at,
                focus,
                period_from,
                period_to,
                title,
                summary,
                json.dumps(bullets, ensure_ascii=False),
                model,
                provider,
            ),
        )
        return int(cursor.lastrowid), created_at


def list_chat(limit: int = 20) -> list[dict[str, Any]]:
    init_db()
    with _LOCK, _connect() as connection:
        rows = connection.execute(
            "SELECT * FROM chat_log ORDER BY id DESC LIMIT ?", (limit,)
        ).fetchall()
    return [_row_to_dict(row) for row in rows]


def list_insights(limit: int = 20) -> list[dict[str, Any]]:
    init_db()
    with _LOCK, _connect() as connection:
        rows = connection.execute(
            "SELECT * FROM insight_log ORDER BY id DESC LIMIT ?", (limit,)
        ).fetchall()
    return [_row_to_dict(row) for row in rows]
