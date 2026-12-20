from __future__ import annotations

from app.text_to_sql import _extract_sql, _result_fact, validate_sql


def test_extract_sql_strips_markdown_fence_and_semicolon():
    raw = "```sql\nSELECT count(*) FROM pesanan;\n```"
    assert _extract_sql(raw) == "SELECT count(*) FROM pesanan"


def test_validate_accepts_select_and_cte_with_allowed_tables():
    simple = (
        "SELECT p.status, count(*) AS jumlah FROM pesanan p "
        "WHERE p.waktu_dibuat::date BETWEEN DATE '2026-11-01' AND DATE '2026-11-30' "
        "GROUP BY p.status"
    )
    assert validate_sql(simple) == []

    cte = (
        "WITH omzet AS ("
        "SELECT sum(COALESCE(i.subtotal_sebelum_diskon, 0)) AS nilai "
        "FROM pesanan p JOIN item_pesanan i ON i.id_pesanan = p.id_pesanan"
        ") SELECT nilai FROM omzet"
    )
    assert validate_sql(cte) == []


def test_validate_rejects_ddl_dml_multi_statement_and_comments():
    assert validate_sql("DELETE FROM pesanan") != []
    assert validate_sql("SELECT 1; DROP TABLE pesanan") != []
    assert validate_sql("SELECT 1 -- komentar") != []
    assert validate_sql("SELECT 1 /* komentar */") != []
    assert validate_sql("SELECT * FROM pesanan FOR UPDATE") != []
    assert validate_sql("") != []


def test_validate_rejects_disallowed_tables_and_schemas():
    assert validate_sql("SELECT * FROM user") != []
    assert validate_sql("SELECT * FROM information_schema.tables") != []
    assert validate_sql("SELECT * FROM public.ai_knowledge_chunk") != []
    assert validate_sql("SELECT pg_sleep(10)") != []


def test_result_fact_formats_rows_and_handles_empty():
    fact = _result_fact(
        ["bulan", "omzet"],
        [["2026-10-01", 111061713]],
        "SELECT 1",
        truncated=False,
    )
    assert fact["engine"] == "postgres-text-to-sql"
    assert "omzet" in fact["content"]
    assert "111061713" in fact["content"]

    empty = _result_fact(["bulan"], [], "SELECT 1", truncated=False)
    assert "tidak ada baris" in empty["content"]
