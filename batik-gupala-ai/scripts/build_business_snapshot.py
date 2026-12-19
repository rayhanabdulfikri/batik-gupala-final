"""Menyusun ringkasan data bisnis untuk chatbot asisten pemilik (internal).

Sumber: data demo ekspor TikTok Shop (`data/reference/seed-tiktok.json`).
Skrip ini tidak mengubah data mentah; hasilnya `data/reference/business_snapshot.json`
yang dipakai layanan AI untuk menjawab pertanyaan bisnis (penjualan, pesanan,
keuangan) tanpa perlu mengakses tabel dashboard secara langsung.
"""

from __future__ import annotations

import json
import sys
from collections import Counter, defaultdict
from datetime import date
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from app import config  # noqa: E402

SEED_CANDIDATES = [
    ROOT / "data" / "reference" / "seed-tiktok.json",
    ROOT.parent / "batik-gupala-app" / "src" / "dummy" / "seed-tiktok.json",
]
SEED_PATH = next((path for path in SEED_CANDIDATES if path.exists()), SEED_CANDIDATES[0])
OUTPUT_PATH = ROOT / "data" / "reference" / "business_snapshot.json"

MONTH_LABELS = [
    "Januari", "Februari", "Maret", "April", "Mei", "Juni",
    "Juli", "Agustus", "September", "Oktober", "November", "Desember",
]


def _num(value: Any) -> float:
    try:
        return float(value or 0)
    except (TypeError, ValueError):
        return 0.0


def _round(value: float) -> float:
    rounded = round(float(value), 2)
    return int(rounded) if rounded.is_integer() else rounded


def _month_label(month_key: str) -> str:
    year, month = month_key.split("-")
    return f"{MONTH_LABELS[int(month) - 1]} {year}"


def _parse_period(raw: Any) -> tuple[str, str]:
    # contoh: "2026/10/01-2026/11/20"
    text = str(raw or "").strip()
    if "-" not in text:
        return "2026-10-01", "2026-11-20"
    left, right = text.split("-", 1)
    start = date(int(left.split("/")[0]), int(left.split("/")[1]), int(left.split("/")[2]))
    end = date(int(right.split("/")[0]), int(right.split("/")[1]), int(right.split("/")[2]))
    return start.isoformat(), end.isoformat()


def _month_complete(month_key: str, coverage_from: str, coverage_to: str) -> bool:
    year, month = (int(part) for part in month_key.split("-"))
    start = date(year, month, 1)
    next_month = date(year + (1 if month == 12 else 0), 1 if month == 12 else month + 1, 1)
    end = date.fromordinal(next_month.toordinal() - 1)
    coverage_start = date.fromisoformat(coverage_from)
    coverage_end = date.fromisoformat(coverage_to)
    return coverage_start <= start and coverage_end >= end


def _top(counter: dict[str, float], limit: int = 5, unit: str = "revenue") -> list[dict[str, Any]]:
    items = sorted(counter.items(), key=lambda pair: (-pair[1], pair[0]))[:limit]
    return [{"name": name, unit: _round(value)} for name, value in items]


def build_snapshot(seed: dict[str, Any]) -> dict[str, Any]:
    orders = seed.get("orders") or []
    earnings = seed.get("earnings") or []
    coverage_from, coverage_to = _parse_period(seed.get("period"))
    source_label = str(seed.get("source") or "TikTok Shop @batikgupala")

    monthly_orders: dict[str, list[dict[str, Any]]] = defaultdict(list)
    monthly_earnings: dict[str, list[dict[str, Any]]] = defaultdict(list)

    for order in orders:
        month_key = str(order.get("date") or "")[:7]
        if len(month_key) == 7:
            monthly_orders[month_key].append(order)
    for row in earnings:
        month_key = str(row.get("date") or "")[:7]
        if len(month_key) == 7:
            monthly_earnings[month_key].append(row)

    months: dict[str, Any] = {}
    for month_key in sorted(monthly_orders):
        rows = monthly_orders[month_key]
        active = [row for row in rows if str(row.get("status") or "") != "Dibatalkan"]

        revenue = 0.0
        gross = 0.0
        discount = 0.0
        units = 0
        returned_units = 0
        order_ids: set[str] = set()
        all_order_ids: set[str] = set()
        cancelled_ids: set[str] = set()
        status_by_order: dict[str, str] = {}
        product_revenue: dict[str, float] = defaultdict(float)
        product_units: dict[str, float] = defaultdict(float)
        motif_revenue: dict[str, float] = defaultdict(float)
        type_revenue: dict[str, float] = defaultdict(float)
        size_units: dict[str, float] = defaultdict(float)
        province_orders: set[tuple[str, str]] = set()
        channel_orders: set[tuple[str, str]] = set()
        payment_orders: set[tuple[str, str]] = set()
        courier_orders: set[tuple[str, str]] = set()

        for row in rows:
            order_id = str(row.get("orderId") or "")
            status = str(row.get("status") or "").strip()
            if order_id:
                all_order_ids.add(order_id)
                status_by_order.setdefault(order_id, status)
            if status == "Dibatalkan":
                if order_id:
                    cancelled_ids.add(order_id)
                continue

            qty = _num(row.get("qty"))
            return_qty = _num(row.get("returnQty"))
            net_qty = max(qty - return_qty, 0.0)
            ratio = (net_qty / qty) if qty > 0 else 0.0
            row_revenue = _num(row.get("net")) * ratio
            revenue += row_revenue
            gross += _num(row.get("gross")) * ratio
            discount += _num(row.get("discount")) * ratio
            units += int(round(net_qty))
            returned_units += int(round(return_qty))

            if order_id:
                order_ids.add(order_id)
                for bucket, field in (
                    (province_orders, "province"),
                    (channel_orders, "channel"),
                    (payment_orders, "payment"),
                    (courier_orders, "courier"),
                ):
                    value = str(row.get(field) or "").strip()
                    if value:
                        bucket.add((order_id, value))

            product_name = str(row.get("productName") or "").strip()
            motif = str(row.get("motif") or "").strip()
            product_type = str(row.get("type") or "").strip()
            size = str(row.get("size") or "").strip()
            if product_name:
                product_revenue[product_name] += row_revenue
                product_units[product_name] += net_qty
            if motif:
                motif_revenue[motif] += row_revenue
            if product_type:
                type_revenue[product_type] += row_revenue
            if size:
                size_units[size] += net_qty

        def _unique_counts(pairs: set[tuple[str, str]]) -> Counter:
            return Counter(value for _, value in pairs)

        earnings_rows = monthly_earnings.get(month_key, [])
        earnings_summary = {
            "transactions": len(earnings_rows),
            "revenue": _round(sum(_num(row.get("revenue")) for row in earnings_rows)),
            "refund": _round(sum(_num(row.get("refund")) for row in earnings_rows)),
            "totalFee": _round(sum(_num(row.get("totalFee")) for row in earnings_rows)),
            "commission": _round(sum(_num(row.get("commission")) for row in earnings_rows)),
            "preorderFee": _round(sum(_num(row.get("preorderFee")) for row in earnings_rows)),
            "shipping": _round(sum(_num(row.get("shipping")) for row in earnings_rows)),
            "settlement": _round(sum(_num(row.get("settlement")) for row in earnings_rows)),
        }

        total_orders = len(all_order_ids)
        active_orders = len(order_ids)
        cancelled_orders = len(cancelled_ids)
        months[month_key] = {
            "label": _month_label(month_key),
            "complete": _month_complete(month_key, coverage_from, coverage_to),
            "periodFrom": f"{month_key}-01",
            "periodTo": coverage_to if month_key == coverage_to[:7] else f"{month_key}-31",
            "sales": {
                "revenue": _round(revenue),
                "grossSales": _round(gross),
                "discount": _round(discount),
                "orders": active_orders,
                "units": units,
                "returnedUnits": returned_units,
                "aov": _round(revenue / active_orders) if active_orders else 0,
                "revenuePerPcs": _round(revenue / units) if units else 0,
            },
            "orders": {
                "allOrders": total_orders,
                "countedOrders": active_orders,
                "cancelledOrders": cancelled_orders,
                "cancellationRatePercent": round(cancelled_orders / total_orders * 100, 2)
                if total_orders
                else 0,
                "statusBreakdown": dict(Counter(status_by_order.values())),
            },
            "topProducts": [
                {
                    "name": name,
                    "revenue": _round(product_revenue[name]),
                    "units": _round(product_units[name]),
                }
                for name, _ in sorted(
                    product_revenue.items(), key=lambda pair: (-pair[1], pair[0])
                )[:5]
            ],
            "topMotifs": _top(motif_revenue, 5),
            "revenueByType": _top(type_revenue, 5),
            "topSizesByUnits": _top(size_units, 5, unit="units"),
            "topProvincesByOrders": [
                {"name": name, "orders": count}
                for name, count in _unique_counts(province_orders).most_common(5)
            ],
            "topChannelsByOrders": [
                {"name": name, "orders": count}
                for name, count in _unique_counts(channel_orders).most_common(5)
            ],
            "topPaymentMethodsByOrders": [
                {"name": name, "orders": count}
                for name, count in _unique_counts(payment_orders).most_common(5)
            ],
            "topCouriersByOrders": [
                {"name": name, "orders": count}
                for name, count in _unique_counts(courier_orders).most_common(5)
            ],
            "earnings": earnings_summary,
        }

    withdrawals = seed.get("withdrawals") or []
    unsettled = seed.get("unsettled") or []
    withdrawal_summary = {
        "count": len(withdrawals),
        "totalWithdrawn": _round(
            sum(
                abs(_num(item.get("amount")))
                for item in withdrawals
                if str(item.get("status") or "").lower() in {"transferred", "berhasil", "success"}
            )
        ),
        "statuses": dict(Counter(str(item.get("status") or "unknown") for item in withdrawals)),
    }
    unsettled_summary = {
        "count": len(unsettled),
        "estimatedSettlement": _round(sum(_num(item.get("estSettlement")) for item in unsettled)),
        "estimatedFee": _round(sum(_num(item.get("estFee")) for item in unsettled)),
    }

    return {
        "source": f"seed-tiktok.json (data demo ekspor TikTok Shop @batikgupala: {source_label})",
        "isDemo": True,
        "coverage": {
            "from": coverage_from,
            "to": coverage_to,
            "note": (
                f"Data demo ekspor TikTok Shop periode {coverage_from} s.d. {coverage_to}; "
                "November 2026 belum lengkap (hanya sampai 20 November 2026)."
            ),
        },
        "availableMonths": [
            {
                "key": key,
                "label": months[key]["label"],
                "complete": months[key]["complete"],
                "periodFrom": months[key]["periodFrom"],
                "periodTo": months[key]["periodTo"],
            }
            for key in sorted(months)
        ],
        "months": months,
        "account": {
            "withdrawals": withdrawal_summary,
            "unsettled": unsettled_summary,
        },
        "notes": [
            "Angka penjualan bulanan dihitung dari pesanan berstatus selain Dibatalkan, dikurangi porsi unit yang diretur.",
            "Data HPP dan laba bersih tidak tersedia pada ringkasan demo ini; jangan mengarang angkanya.",
            "Data periode setelah 20 November 2026 belum tersedia.",
        ],
    }


def build() -> dict[str, Any]:
    if not SEED_PATH.exists():
        raise FileNotFoundError(
            f"Data referensi tidak ditemukan: {SEED_PATH}. Letakkan seed-tiktok.json di data/reference/."
        )
    with SEED_PATH.open(encoding="utf-8") as handle:
        seed = json.load(handle)
    snapshot = build_snapshot(seed)
    OUTPUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    with OUTPUT_PATH.open("w", encoding="utf-8") as handle:
        json.dump(snapshot, handle, indent=2, ensure_ascii=False)
    print(f"Ringkasan data bisnis disimpan ke {OUTPUT_PATH}")
    for key, value in snapshot["months"].items():
        sales = value["sales"]
        print(
            f"- {value['label']}: revenue Rp{sales['revenue']:,} | orders {sales['orders']} "
            f"| units {sales['units']} | lengkap={value['complete']}"
        )
    return snapshot


if __name__ == "__main__":
    build()
