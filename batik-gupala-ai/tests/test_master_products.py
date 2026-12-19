from __future__ import annotations

import pandas as pd

from scripts import build_master_products as bmp


def _sku_catalog() -> pd.DataFrame:
    rows = [
        ("KMJ-PARANG GENI MERAH-L", "KMJ", "Kemeja", "Parang Geni Merah", "L"),
        ("KMJ-PATRAVALI-L", "KMJ", "Kemeja", "Patravali", "L"),
        ("HEM-PATRAVALI-L", "HEM", "Hem", "Patravali", "L"),
        ("KMJ-GEOMETRY NAVY-XL", "KMJ", "Kemeja", "Geometry Navy", "XL"),
        ("KMJ-MERAK TARUNG GOLD-L", "KMJ", "Kemeja", "Merak Tarung Gold", "L"),
        ("KMJ-KEMBANG LUNGLUNGAN MAHOGANY-L", "KMJ", "Kemeja", "Kembang Lunglungan Mahogany", "L"),
        ("HEM-KAWUNG GENI BIRU-L", "HEM", "Hem", "Kawung Geni Biru", "L"),
    ]
    return pd.DataFrame(
        [
            {
                "seller_sku": sku,
                "kode_kategori": code,
                "jenis": jenis,
                "motif": motif,
                "ukuran": size,
                "harga_normal_min": 200000,
                "harga_normal_max": 200000,
                "harga_setelah_diskon_min": 150000,
                "harga_setelah_diskon_max": 150000,
            }
            for sku, code, jenis, motif, size in rows
        ]
    )


def test_parse_seller_sku_extracts_type_motif_and_size():
    parsed = bmp.parse_seller_sku("KMJ-MARTANDA PUTIH - XXXL (3L)")
    assert parsed["kode_kategori"] == "KMJ"
    assert parsed["jenis"] == "Kemeja"
    assert parsed["motif"] == "Martanda Putih"
    assert parsed["ukuran"] == "XXXL"

    parsed_kain = bmp.parse_seller_sku("KAIN-KUSUMA LATA")
    assert parsed_kain["jenis"] == "Kain"
    assert parsed_kain["ukuran"] == "Kain"


def test_parse_product_title_splits_hyphen_without_spaces():
    jenis, motif = bmp.parse_product_title(
        "GEOMETRI NAVY-Baju kemeja Batik Pria Dewasa Premium Modern"
    )
    assert jenis == "Kemeja"
    assert motif == "Geometry Navy"


def test_exact_motif_matches_all_types_and_sizes():
    sku = _sku_catalog()
    matched, note = bmp._match_skus_for_product(
        "PATRAVALI BUTTER YELLOW - baju kemeja & hem batik cowok modern",
        "Patravali Butter Yellow",
        "Kemeja & Hem",
        sku,
    )
    assert note == "cocok motif"
    assert set(matched["kode_kategori"]) == {"KMJ", "HEM"}


def test_no_false_match_when_only_one_motif_word_overlaps():
    sku = _sku_catalog()
    # "Parang Geni Gold" tidak boleh cocok ke "Parang Geni Merah" (warna beda).
    matched, note = bmp._match_skus_for_product(
        "PARANG GENI GOLD Baju Batik Pria Kemeja Dewasa Premium",
        "Parang Geni Gold",
        "Kemeja",
        sku,
    )
    assert matched.empty
    assert note == "tidak cocok"

    # "Abstrak Peach Pink" tidak boleh cocok ke "Abstrak Maroon".
    matched2, _ = bmp._match_skus_for_product(
        "ABSTRAK PEACH PINK - baju kemeja & hem batik cowok modern",
        "Abstrak Peach Pink",
        "Kemeja & Hem",
        sku,
    )
    assert matched2.empty


def test_alias_and_unique_colorless_match():
    sku = _sku_catalog()
    matched_alias, note_alias = bmp._match_skus_for_product(
        "GEOMETRI NAVY-Baju kemeja Batik Pria Dewasa",
        "Geometry Navy",
        "Kemeja",
        sku,
    )
    assert note_alias == "cocok alias"
    assert list(matched_alias["motif"]) == ["Geometry Navy"]

    matched_gold, note_gold = bmp._match_skus_for_product(
        "MERAK TARUNG Jahitan Reguler Fit Baju Batik Pria",
        "Merak Tarung",
        "Kemeja",
        sku,
    )
    assert note_gold == "cocok motif tanpa warna"
    assert list(matched_gold["motif"]) == ["Merak Tarung Gold"]


def test_does_not_cross_garment_type_or_ambiguous_colors():
    sku = _sku_catalog()
    # "Kawung Geni Biru" hanya ada sebagai Hem di pesanan; produk Kemeja tidak dipaksa cocok.
    matched_kemeja, _ = bmp._match_skus_for_product(
        "Baju Kemeja Batik motif Kawung Geni Biru Reguler Fit",
        "Kawung Geni Biru",
        "Kemeja",
        sku,
    )
    assert matched_kemeja.empty

    matched_hem, note_hem = bmp._match_skus_for_product(
        "KAWUNG GENI BIRU Hem Batik Premium",
        "Kawung Geni Biru",
        "Hem",
        sku,
    )
    assert note_hem == "cocok motif"
    assert len(matched_hem) == 1


def test_extra_word_between_motif_tokens_still_matches():
    sku = _sku_catalog()
    matched, note = bmp._match_skus_for_product(
        "KEMBANG LUNGLUNGAN COKLAT MAHOGANY Baju Batik Pria",
        "Kembang Lunglungan Coklat Mahogany",
        "Kemeja",
        sku,
    )
    assert note == "cocok motif"
    assert list(matched["motif"]) == ["Kembang Lunglungan Mahogany"]
