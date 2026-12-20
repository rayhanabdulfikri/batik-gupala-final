"""Menyusun korpus pengetahuan Batik Gupala untuk RAG.

Sumber:
- Katalog produk & harga dari data contoh proyek (batik-gupala-app/src/dummy/seed-tiktok.json)
  yang berasal dari ekspor TikTok Shop @gupalastore. Data ini adalah data demo/sampel;
  ganti/tambah dengan data asli tim DS saat tersedia lalu jalankan ulang script ini.
- FAQ & profil bisnis berdasarkan alur aplikasi Batik Gupala.

Output: data/knowledge/gupala_kb.json (daftar dokumen {id, title, source, topic, content}).
"""

from __future__ import annotations

import json
import sys
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from app import config  # noqa: E402

SEED_CANDIDATES = [
    ROOT / "data" / "reference" / "seed-tiktok.json",
    ROOT.parent / "batik-gupala-app" / "src" / "dummy" / "seed-tiktok.json",
]
SEED_PATH = next((path for path in SEED_CANDIDATES if path.exists()), SEED_CANDIDATES[0])
OUTPUT_PATH = config.KNOWLEDGE_DIR / "gupala_kb.json"
SNAPSHOT_PATH = config.BASE_DIR / "data" / "reference" / "business_snapshot.json"

TYPE_LABEL = {"Kemeja": "Kemeja Batik", "Hem": "Hem Batik", "Kain": "Kain Batik"}


def _rupiah(value: float) -> str:
    return "Rp" + f"{int(round(value)):,}".replace(",", ".")


def _rupiah_decimal(value: float) -> str:
    text = f"{float(value):,.2f}"
    return "Rp" + text.replace(",", "_").replace(".", ",").replace("_", ".")


def _count(value: float) -> str:
    rounded = float(value)
    if rounded.is_integer():
        return f"{int(rounded):,}".replace(",", ".")
    return f"{rounded:,.2f}".replace(",", "_").replace(".", ",").replace("_", ".")


def _named_items(items: list[dict], value_key: str, money: bool = False, limit: int = 5) -> str:
    parts: list[str] = []
    for item in items[:limit]:
        value = item.get(value_key, 0)
        formatted = _rupiah(value) if money else _count(value)
        parts.append(f"{item.get('name', '-')} ({formatted})")
    return "; ".join(parts) if parts else "belum tersedia"


def _load_orders() -> list[dict]:
    if not SEED_PATH.exists():
        return []
    try:
        with SEED_PATH.open(encoding="utf-8") as handle:
            seed = json.load(handle)
        return seed.get("orders") or []
    except (OSError, ValueError):
        return []


def _catalog_documents(orders: list[dict]) -> list[dict]:
    grouped: dict[tuple[str, str], dict] = defaultdict(
        lambda: {"min": None, "max": None, "sizes": set(), "count": 0}
    )
    for order in orders:
        motif = str(order.get("motif") or "").strip()
        product_type = str(order.get("type") or "").strip()
        if not motif or motif == "Motif Lainnya" or not product_type:
            continue
        price = order.get("unitPrice")
        entry = grouped[(motif, product_type)]
        entry["count"] += 1
        if isinstance(price, (int, float)):
            entry["min"] = price if entry["min"] is None else min(entry["min"], price)
            entry["max"] = price if entry["max"] is None else max(entry["max"], price)
        size = str(order.get("size") or "").strip()
        if size:
            entry["sizes"].add(size)

    docs: list[dict] = []
    for (motif, product_type), entry in sorted(grouped.items()):
        sizes = sorted(entry["sizes"], key=lambda item: (item == "Kain", len(item), item))
        sizes_text = ", ".join(sizes) if sizes else "belum tercatat"
        label = TYPE_LABEL.get(product_type, product_type)
        if entry["min"] is not None and entry["max"] is not None:
            if entry["min"] == entry["max"]:
                price_text = f"harga {_rupiah(entry['min'])}"
            else:
                price_text = f"kisaran harga {_rupiah(entry['min'])} sampai {_rupiah(entry['max'])}"
        else:
            price_text = "harga belum tercatat"
        docs.append(
            {
                "id": f"produk-{product_type.lower()}-{motif.lower().replace(' ', '-')}",
                "title": f"{label} motif {motif}",
                "source": "seed-tiktok.json (data demo ekspor TikTok Shop @gupalastore)",
                "topic": "produk",
                "content": (
                    f"{label} motif {motif} tersedia dalam ukuran {sizes_text}, "
                    f"{price_text}. Motif {motif} merupakan bagian dari koleksi batik Batik Gupala."
                ),
            }
        )
    return docs


def _motif_summary(orders: list[dict]) -> dict:
    motifs = sorted({str(order.get("motif")) for order in orders if order.get("motif")})
    motifs = [motif for motif in motifs if motif != "Motif Lainnya"]
    types = sorted({str(order.get("type")) for order in orders if order.get("type")})
    return {
        "id": "katalog-motif",
        "title": "Daftar motif dan jenis produk Batik Gupala",
        "source": "normalizers.js & seed-tiktok.json (data demo)",
        "topic": "produk",
        "content": (
            "Batik Gupala memiliki koleksi motif antara lain: "
            + ", ".join(motifs)
            + ". Jenis produk yang tersedia: "
            + ", ".join(TYPE_LABEL.get(item, item) for item in types)
            + ". Detail stok dan harga tiap motif mengikuti katalog di TikTok Shop @gupalastore."
        ),
    }


def _static_documents() -> list[dict]:
    return [
        {
            "id": "profil-bisnis",
            "title": "Profil Batik Gupala",
            "source": "README proyek & data toko TikTok Shop @gupalastore",
            "topic": "umum",
            "content": (
                "Batik Gupala adalah UMKM batik Indonesia yang menjual Kemeja Batik, Hem Batik, "
                "dan Kain Batik dengan berbagai motif pilihan. Penjualan dilakukan melalui TikTok Shop "
                "@gupalastore. Dashboard internal membantu pemilik memantau penjualan, pesanan, dan "
                "keuangan toko. Asisten Bisnis internal membantu pemilik/pengguna dashboard menjawab "
                "pertanyaan seputar produk, penjualan, pesanan, dan keuangan berdasarkan data toko."
            ),
        },
        {
            "id": "faq-cara-pesan",
            "title": "Cara memesan produk Batik Gupala",
            "source": "alur aplikasi Batik Gupala & TikTok Shop",
            "topic": "pemesanan",
            "content": (
                "Pemesanan produk Batik Gupala dilakukan melalui TikTok Shop @gupalastore. "
                "Pilih produk, motif, dan ukuran yang diinginkan, lalu lakukan checkout. "
                "Pesanan juga dapat dibuat saat siaran langsung (LIVE) atau melalui keranjang kuning. "
                "Untuk bantuan mengenai pesanan khusus, pembeli dapat menghubungi penjual."
            ),
        },
        {
            "id": "faq-ukuran",
            "title": "Panduan ukuran produk Batik Gupala",
            "source": "data variasi pesanan TikTok Shop (demo)",
            "topic": "produk",
            "content": (
                "Kemeja Batik dan Hem Batik tersedia dalam berbagai ukuran sesuai katalog, umumnya "
                "mulai dari S, M, L, XL, XXL, hingga ukuran besar seperti XXXL, XXXXL, dan XXXXXL "
                "tergantung motif. Kain batik umumnya berukuran all size atau dijual per potong. "
                "Pilih ukuran sesuai tabel di halaman produk; jika ragu, tanyakan ketersediaan ukuran "
                "kepada penjual."
            ),
        },
        {
            "id": "faq-pembayaran",
            "title": "Metode pembayaran yang tersedia",
            "source": "data metode pembayaran pesanan TikTok Shop (demo)",
            "topic": "pembayaran",
            "content": (
                "Pembayaran mengikuti metode yang tersedia di TikTok Shop, antara lain Bayar di tempat (COD), "
                "transfer bank, QRIS, DANA, GoPay, TikTok Shop Balance, kartu kredit/debit, dan PayLater. "
                "Total pembayaran dan ongkos kirim dapat dilihat di halaman checkout sebelum membayar. "
                "Voucher atau diskon mengikuti promo yang sedang aktif di Toko TikTok Shop @gupalastore."
            ),
        },
        {
            "id": "faq-pengiriman",
            "title": "Pengiriman dan pelacakan pesanan",
            "source": "data ekspedisi pesanan TikTok Shop (demo)",
            "topic": "pengiriman",
            "content": (
                "Pesanan Batik Gupala dikirim melalui ekspedisi yang dipilih saat checkout di TikTok Shop, "
                "seperti J&T Express dan J&T Cargo. Estimasi waktu tiba tergantung alamat tujuan dan "
                "ekspedisi yang dipilih. Nomor resi dan status pengiriman dapat dilihat di halaman pesanan "
                "TikTok Shop. Status pesanan dapat berupa Perlu dikirim, Dalam pengiriman (Sedang transit), "
                "Terkirim, atau Selesai."
            ),
        },
        {
            "id": "faq-keluhan-retur",
            "title": "Keluhan, retur, dan pengembalian dana",
            "source": "alur penanganan keluhan proyek Batik Gupala",
            "topic": "keluhan",
            "content": (
                "Jika produk yang diterima rusak, salah kirim, ukuran tidak sesuai, atau tidak sesuai deskripsi, "
                "pembeli dapat menyampaikan keluhan kepada penjual dengan menyebutkan nomor pesanan dan detail masalah. "
                "Keluhan akan dicatat dan diteruskan kepada pemilik Batik Gupala untuk ditindaklanjuti. "
                "Pengajuan retur atau pengembalian dana mengikuti kebijakan TikTok Shop dan akan dibantu oleh penjual."
            ),
        },
        {
            "id": "faq-bahan-perawatan",
            "title": "Bahan dan perawatan produk batik",
            "source": "panduan umum & deskripsi produk",
            "topic": "produk",
            "content": (
                "Detail bahan setiap produk dapat dilihat pada deskripsi produk di TikTok Shop atau ditanyakan "
                "kepada penjual. Perawatan umum batik: cuci dengan lembut, hindari pemutih, dan keringkan di "
                "tempat teduh agar warna dan motif tetap awet."
            ),
        },
        {
            "id": "faq-pesanan-khusus",
            "title": "Pesanan khusus, grosir, dan pre-order",
            "source": "profil bisnis Batik Gupala",
            "topic": "pemesanan",
            "content": (
                "Untuk kebutuhan pesanan dalam jumlah banyak, seragam, atau motif khusus, silakan hubungi "
                "penjual/pemilik Batik Gupala untuk konfirmasi ketersediaan, harga, dan waktu pengerjaan. "
                "Status pre-order dapat dilihat pada halaman produk di TikTok Shop."
            ),
        },
    ]


def _load_snapshot() -> dict:
    if SNAPSHOT_PATH.exists():
        try:
            with SNAPSHOT_PATH.open(encoding="utf-8") as handle:
                return json.load(handle)
        except (OSError, ValueError):
            pass
    if not SEED_PATH.exists():
        return {}
    from scripts.build_business_snapshot import build_snapshot

    with SEED_PATH.open(encoding="utf-8") as handle:
        seed = json.load(handle)
    snapshot = build_snapshot(seed)
    SNAPSHOT_PATH.parent.mkdir(parents=True, exist_ok=True)
    with SNAPSHOT_PATH.open("w", encoding="utf-8") as handle:
        json.dump(snapshot, handle, indent=2, ensure_ascii=False)
    return snapshot


def _business_documents(snapshot: dict) -> list[dict]:
    if not snapshot:
        return []
    docs: list[dict] = []
    coverage = snapshot.get("coverage") or {}
    source_label = "seed-tiktok.json (data demo ekspor TikTok Shop @gupalastore)"

    for key, month in sorted((snapshot.get("months") or {}).items()):
        label = str(month.get("label") or key)
        period = f"{month.get('periodFrom', '?')} s.d. {month.get('periodTo', '?')}"
        status_note = (
            "data lengkap"
            if month.get("complete")
            else f"data belum lengkap, baru sampai {month.get('periodTo', '?')}; angka belum mencakup seluruh bulan"
        )
        sales = month.get("sales") or {}
        orders = month.get("orders") or {}
        earnings = month.get("earnings") or {}

        top_products = "; ".join(
            f"{item.get('name', '-')} (revenue {_rupiah(item.get('revenue', 0))}, {_count(item.get('units', 0))} unit)"
            for item in (month.get("topProducts") or [])[:5]
        ) or "belum tersedia"
        status_text = "; ".join(
            f"{name}: {count}" for name, count in (orders.get("statusBreakdown") or {}).items()
        ) or "belum tersedia"

        docs.append(
            {
                "id": f"bisnis-penjualan-{key}",
                "title": f"Ringkasan penjualan {label}",
                "source": source_label,
                "topic": "penjualan",
                "content": (
                    f"Ringkasan penjualan {label} untuk Batik Gupala, periode {period} ({status_note}). "
                    f"Penjualan bersih (revenue) {_rupiah(sales.get('revenue', 0))} dari "
                    f"{_count(sales.get('orders', 0))} pesanan aktif dan {_count(sales.get('units', 0))} unit terjual. "
                    f"GMV kotor {_rupiah(sales.get('grossSales', 0))}, total diskon {_rupiah(sales.get('discount', 0))}, "
                    f"unit diretur {_count(sales.get('returnedUnits', 0))}. "
                    f"Rata-rata nilai pesanan (AOV) {_rupiah_decimal(sales.get('aov', 0))}, "
                    f"revenue per pcs {_rupiah_decimal(sales.get('revenuePerPcs', 0))}. "
                    f"Produk dengan penjualan tertinggi: {top_products}. "
                    f"Motif dengan penjualan tertinggi (revenue): {_named_items(month.get('topMotifs') or [], 'revenue', money=True)}. "
                    f"Penjualan per jenis produk: {_named_items(month.get('revenueByType') or [], 'revenue', money=True)}. "
                    f"Ukuran terlaris (unit): {_named_items(month.get('topSizesByUnits') or [], 'units')}."
                ),
            }
        )
        docs.append(
            {
                "id": f"bisnis-pesanan-{key}",
                "title": f"Pesanan dan operasional {label}",
                "source": source_label,
                "topic": "pesanan",
                "content": (
                    f"Pesanan dan operasional {label} untuk Batik Gupala, periode {period} ({status_note}). "
                    f"Total pesanan {_count(orders.get('allOrders', 0))}, pesanan dihitung {_count(orders.get('countedOrders', 0))}, "
                    f"pesanan dibatalkan {_count(orders.get('cancelledOrders', 0))} "
                    f"(tingkat pembatalan {str(orders.get('cancellationRatePercent', 0)).replace('.', ',')}%). "
                    f"Rincian status pesanan: {status_text}. "
                    f"Provinsi tujuan dengan pesanan terbanyak: {_named_items(month.get('topProvincesByOrders') or [], 'orders')}. "
                    f"Kanal penjualan dengan pesanan terbanyak: {_named_items(month.get('topChannelsByOrders') or [], 'orders')}. "
                    f"Metode pembayaran terbanyak: {_named_items(month.get('topPaymentMethodsByOrders') or [], 'orders')}. "
                    f"Ekspedisi terbanyak: {_named_items(month.get('topCouriersByOrders') or [], 'orders')}."
                ),
            }
        )
        docs.append(
            {
                "id": f"bisnis-keuangan-{key}",
                "title": f"Keuangan dan pendapatan platform {label}",
                "source": source_label,
                "topic": "keuangan",
                "content": (
                    f"Ringkasan keuangan (earnings) TikTok Shop {label} untuk Batik Gupala, periode {period} ({status_note}). "
                    f"Total pendapatan tercatat {_rupiah(earnings.get('revenue', 0))}, refund {_rupiah(earnings.get('refund', 0))}, "
                    f"total biaya platform {_rupiah(earnings.get('totalFee', 0))}, komisi {_rupiah(earnings.get('commission', 0))}, "
                    f"biaya pre-order {_rupiah(earnings.get('preorderFee', 0))}, ongkos kirim {_rupiah(earnings.get('shipping', 0))}, "
                    f"dan settlement/pencairan {_rupiah(earnings.get('settlement', 0))} dari "
                    f"{_count(earnings.get('transactions', 0))} transaksi. "
                    "Data HPP, laba kotor, laba bersih, biaya iklan, dan pengeluaran operasional belum tersedia pada data demo ini."
                ),
            }
        )

    account = snapshot.get("account") or {}
    withdrawals = account.get("withdrawals") or {}
    unsettled = account.get("unsettled") or {}
    statuses = "; ".join(
        f"{name}: {count}" for name, count in (withdrawals.get("statuses") or {}).items()
    ) or "belum tersedia"
    docs.append(
        {
            "id": "bisnis-saldo-penarikan",
            "title": "Saldo, piutang, dan penarikan dana Batik Gupala",
            "source": source_label,
            "topic": "keuangan",
            "content": (
                f"Ringkasan saldo dan penarikan dana TikTok Shop Batik Gupala per {coverage.get('to', 'data terbaru')}. "
                f"Total penarikan dana berhasil {_rupiah(withdrawals.get('totalWithdrawn', 0))} dari "
                f"{_count(withdrawals.get('count', 0))} penarikan (status: {statuses}). "
                f"Dana belum cair (unsettled/onhold): {_count(unsettled.get('count', 0))} transaksi dengan estimasi "
                f"settlement {_rupiah(unsettled.get('estimatedSettlement', 0))} dan estimasi biaya "
                f"{_rupiah(unsettled.get('estimatedFee', 0))}."
            ),
        }
    )
    docs.append(
        {
            "id": "bisnis-definisi-metrik",
            "title": "Definisi metrik dan batasan data bisnis Batik Gupala",
            "source": f"README proyek & {source_label}",
            "topic": "umum",
            "content": (
                f"Definisi metrik bisnis Batik Gupala: penjualan bersih (revenue) adalah jumlah SKU Subtotal After Discount "
                f"pada pesanan berstatus selain Dibatalkan, dikurangi porsi barang yang diretur. Pesanan dihitung adalah "
                f"pesanan dengan status selain Dibatalkan. Tingkat pembatalan adalah jumlah pesanan dibatalkan dibagi seluruh "
                f"pesanan. AOV adalah revenue dibagi jumlah pesanan aktif; revenue per pcs adalah revenue dibagi unit terjual bersih. "
                f"Periode cakupan data demo: {coverage.get('from', '?')} s.d. {coverage.get('to', '?')}. "
                f"{coverage.get('note', '')} "
                "Data yang belum tersedia pada data demo ini: HPP per produk, laba kotor, laba bersih, margin, stok, bahan, "
                "deskripsi produk, foto produk, biaya iklan, pengeluaran operasional, dan data bulan di luar periode cakupan. "
                "Jangan mengarang angka untuk data yang belum tersedia tersebut."
            ),
        }
    )
    return docs


def build() -> list[dict]:
    orders = _load_orders()
    documents: list[dict] = []
    documents.extend(_static_documents())
    documents.extend(_business_documents(_load_snapshot()))
    if orders:
        documents.append(_motif_summary(orders))
        documents.extend(_catalog_documents(orders))

    OUTPUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    with OUTPUT_PATH.open("w", encoding="utf-8") as handle:
        json.dump(documents, handle, indent=2, ensure_ascii=False)

    print(f"Korpus pengetahuan disimpan ke {OUTPUT_PATH} ({len(documents)} dokumen)")
    return documents


if __name__ == "__main__":
    build()
