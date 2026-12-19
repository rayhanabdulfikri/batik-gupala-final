"""Membuat dataset intent untuk asisten bisnis internal Batik Gupala (pemilik/pengguna dashboard).

Data mentah tim DS berupa XLSX transaksi/produk (bukan teks percakapan), sehingga
contoh pertanyaan pemilik disusun dari kosakata nyata data tersebut: motif, jenis produk,
ukuran, provinsi, ekspedisi, metode pembayaran, periode/bulan, dan istilah bisnis.
Dataset ini dilabeli manual berbasis aturan template dan diberi label sumbernya.
"""

from __future__ import annotations

import csv
import json
import random
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
SEED_CANDIDATES = [
    BASE_DIR / "data" / "reference" / "seed-tiktok.json",
    BASE_DIR.parent / "batik-gupala-app" / "src" / "dummy" / "seed-tiktok.json",
]
SEED_PATH = next((path for path in SEED_CANDIDATES if path.exists()), SEED_CANDIDATES[0])
OUTPUT_PATH = BASE_DIR / "data" / "processed" / "intent_dataset.csv"

INTENTS = [
    "tanya_produk",
    "tanya_penjualan",
    "tanya_pesanan",
    "tanya_keuangan",
    "di_luar_konteks",
]

# Distribusi sengaja tidak rata (meniru frekuensi alami pertanyaan pemilik).
# Penanganan ketidakseimbangan ada di training/train_intent.py.
TARGET_COUNTS = {
    "tanya_produk": 300,
    "tanya_penjualan": 300,
    "tanya_pesanan": 240,
    "tanya_keuangan": 220,
    "di_luar_konteks": 240,
}

DEFAULT_MOTIFS = [
    "Martanda Rentesan",
    "Parang Godongan",
    "Sawunggaling Hong",
    "Kusuma Lata",
    "Patravali",
    "Geometry Emerald",
    "Mayura Taru",
    "Geni Salju",
    "Godong Geni",
    "Kembang Lunglungan",
    "Anggrek Baby Blue",
]
TYPES = ["kemeja", "hem", "kain"]
SIZES = ["S", "M", "L", "XL", "XXL"]
MONTHS = [
    "januari",
    "februari",
    "maret",
    "april",
    "mei",
    "juni",
    "juli",
    "agustus",
    "september",
    "oktober",
    "november",
    "desember",
    "oktober 2026",
    "november 2026",
    "bulan ini",
    "bulan lalu",
]
DEFAULT_PROVINCES = [
    "Jawa Barat",
    "Jawa Tengah",
    "Jawa Timur",
    "DKI Jakarta",
    "Banten",
    "Bali",
    "Sumatera Utara",
    "Sulawesi Selatan",
    "Kalimantan Timur",
    "Nusa Tenggara Barat",
]
DEFAULT_COURIERS = ["J&T Express", "J&T Cargo", "JNE", "SiCepat"]
DEFAULT_PAYMENTS = ["COD", "transfer bank", "QRIS", "DANA", "GoPay", "kartu kredit"]

TEMPLATES: dict[str, list[str]] = {
    "tanya_produk": [
        "berapa harga {type} motif {motif}?",
        "berapa harga {type} motif {motif} ukuran {size}?",
        "stok {type} motif {motif} ukuran {size} masih ada?",
        "produk {type} motif {motif} tersedia ukuran apa saja?",
        "bahan {type} batik motif {motif} apa?",
        "daftar motif batik gupala apa saja?",
        "katalog {type} batik yang ready stok apa aja?",
        "berapa harga jual {type} motif {motif} di katalog?",
        "spesifikasi kain motif {motif} bagaimana?",
        "apakah motif {motif} tersedia untuk {type}?",
        "harga normal dan harga diskon {type} {motif} berapa?",
        "motif {motif} ada berapa varian ukuran?",
        "berapa harga per pcs kain motif {motif}?",
        "produk apa saja yang dijual batik gupala?",
        "bedanya {type} motif {motif} dengan {type} motif {motif2} apa?",
        "harga {type} motif {motif} ukuran {size} berapa rupiah?",
        "apakah ada {type} motif {motif} warna lain?",
        "motif {motif} tersedia untuk jenis produk apa saja?",
        "kisaran harga {type} motif {motif} berapa?",
        "ukuran paling besar untuk {type} motif {motif} apa?",
        "info katalog {type} motif {motif} dong",
        "apakah kain motif {motif} dijual per potong?",
    ],
    "tanya_penjualan": [
        "berapa penjualan bulan {month}?",
        "berapa omzet bulan {month}?",
        "total revenue bulan {month} berapa?",
        "berapa jumlah pesanan bulan {month}?",
        "produk terlaris bulan {month} apa?",
        "berapa unit terjual bulan {month}?",
        "tren penjualan {month} dibanding bulan sebelumnya bagaimana?",
        "berapa rata-rata nilai pesanan bulan {month}?",
        "penjualan bersih bulan {month} berapa?",
        "motif apa yang paling laku bulan {month}?",
        "berapa revenue kemeja bulan {month}?",
        "provinsi mana yang paling banyak order bulan {month}?",
        "kanal penjualan mana yang paling besar bulan {month}?",
        "berapa penjualan kain batik bulan {month}?",
        "bagaimana performa penjualan {month}?",
        "lima produk dengan penjualan tertinggi bulan {month} apa saja?",
        "berapa total penjualan toko?",
        "revenue bulan {month} naik atau turun?",
        "berapa harga rata-rata per pcs terjual bulan {month}?",
        "ukuran apa yang paling banyak terjual bulan {month}?",
        "berapa kontribusi motif {motif} terhadap penjualan?",
        "produk apa yang paling laku dari sisi penjualan?",
        "omzet {type} motif {motif} berapa?",
        "penjualan bulanan toko dari awal sampai sekarang berapa?",
        "rekap penjualan bulan {month} dong",
        "berapa gmv bulan {month}?",
        "berapa sales bulan {month}?",
        "ringkasan penjualan bulan {month}",
        "produk terlaris toko apa?",
        "berapa kontribusi {type} terhadap total penjualan?",
        "bandingkan penjualan oktober dan november",
    ],
    "tanya_pesanan": [
        "berapa jumlah pesanan bulan {month}?",
        "berapa pesanan yang dibatalkan bulan {month}?",
        "berapa persentase pembatalan pesanan bulan {month}?",
        "berapa pesanan yang diretur bulan {month}?",
        "status pesanan bulan {month} bagaimana sebarannya?",
        "ekspedisi apa yang paling banyak digunakan bulan {month}?",
        "metode pembayaran apa yang paling sering dipakai bulan {month}?",
        "berapa pesanan yang belum terkirim bulan {month}?",
        "provinsi tujuan pesanan terbanyak bulan {month}?",
        "kanal pesanan mana yang paling banyak bulan {month}?",
        "berapa rata-rata pengiriman pesanan?",
        "pesanan dengan status dikirim ada berapa bulan {month}?",
        "berapa unit yang diretur bulan {month}?",
        "pembayaran {payment} masih banyak dipakai bulan {month}?",
        "ringkasan operasional pesanan bulan {month}?",
        "berapa pesanan selesai bulan {month}?",
        "ekspedisi {courier} dipakai berapa pesanan?",
        "pembayaran pakai {payment} berapa pesanan?",
        "kirim ke {province} berapa pesanan bulan {month}?",
        "berapa total pesanan toko sepanjang periode data?",
        "bagaimana kualitas operasional pesanan bulan {month}?",
        "berapa order yang batal?",
        "apakah banyak pesanan yang belum dibayar?",
        "bagaimana sebaran status pesanan bulan {month}?",
        "berapa jumlah order bulan {month}?",
        "ekspedisi {courier} atau {courier2} yang lebih banyak dipakai?",
        "metode pembayaran {payment} atau {payment2} lebih banyak?",
        "pesanan dikirim ke provinsi mana saja?",
    ],
    "tanya_keuangan": [
        "berapa pendapatan bersih bulan {month}?",
        "berapa total biaya platform bulan {month}?",
        "berapa laba bulan {month}?",
        "berapa komisi afiliasi bulan {month}?",
        "berapa biaya iklan bulan {month}?",
        "berapa pengeluaran toko bulan {month}?",
        "berapa saldo yang belum cair?",
        "berapa piutang tiktok shop sekarang?",
        "berapa total penarikan dana yang sudah berhasil?",
        "berapa refund atau pengembalian dana bulan {month}?",
        "berapa settlement bulan {month}?",
        "berapa total fee bulan {month}?",
        "berapa pendapatan bersih setelah biaya bulan {month}?",
        "bagaimana arus kas dan penarikan dana toko?",
        "berapa sisa dana di saldo tiktok shop?",
        "berapa margin keuntungan bulan {month}?",
        "berapa laba kotor bulan {month}?",
        "berapa biaya pre-order bulan {month}?",
        "berapa ongkos kirim yang ditanggung toko bulan {month}?",
        "cek keuangan bulan {month} dong",
        "berapa pendapatan dari earnings bulan {month}?",
        "berapa total pengembalian dana pelanggan bulan {month}?",
        "apakah toko sudah balik modal bulan {month}?",
        "bagaimana kesehatan keuangan toko bulan {month}?",
        "berapa total komisi dan biaya admin bulan {month}?",
        "berapa dana yang masih menggantung di tiktok shop?",
        "apakah ada piutang yang belum dicairkan?",
        "berapa pengeluaran iklan dan operasional toko?",
    ],
    "di_luar_konteks": [
        "harga bitcoin hari ini berapa?",
        "siapa presiden amerika sekarang?",
        "buatkan kode python untuk sorting",
        "resep nasi goreng gimana?",
        "jelaskan teori relativitas",
        "rekomendasi film horor terbaru dong",
        "apa ibu kota australia?",
        "hitung 125 kali 37 berapa?",
        "bagaimana cara belajar bahasa jepang?",
        "ramalan cuaca besok gimana?",
        "tuliskan puisi tentang hujan",
        "sebutkan pemain timnas sepak bola indonesia",
        "apa itu machine learning?",
        "cara membuat website pakai react",
        "nomor darurat polisi berapa?",
        "kapan harga emas naik?",
        "berikan tips investasi saham",
        "siapa pemenang piala dunia 2022?",
        "buatkan caption instagram aesthetic",
        "cara diet sehat dalam seminggu",
        "terjemahkan selamat pagi ke bahasa inggris",
        "berapa hasil akar kuadrat dari 144?",
        "jelaskan cara kerja mesin mobil",
        "apa lagu terbaru taylor swift?",
        "buatkan cerpen tentang persahabatan",
        "bagaimana cara mengurus paspor?",
        "di mana letak menara eiffel?",
        "apa arti kata serendipity?",
        "sarankan laptop untuk kuliah",
        "cara membuat kopi susu di rumah",
        "siapa penemu lampu pijar?",
        "jelaskan perbedaan islam dan kristen",
        "kapan jadwal kereta ke bandung?",
        "berapa jarak bumi ke matahari?",
        "cara main catur untuk pemula",
        "buatkan ringkasan novel laskar pelangi",
        "apa itu blockchain?",
        "tips agar cepat tidur",
        "rekomendasi tempat wisata di bali",
        "hitung rata rata dari 70 80 90",
        "bagaimana cara menyusun cv yang baik?",
        "siapa ceo google sekarang?",
        "apa penyebab gerhana matahari?",
        "ajarkan aku bahasa perancis dasar",
        "buatkan contoh surat lamaran kerja",
        "kapan konser coldplay di jakarta?",
        "apa hukumnya meninggalkan sholat?",
        "cara menghitung zakat mal",
        "siapa aktor utama film avengers?",
        "jelaskan sejarah kemerdekaan india",
        "bagaimana cara menurunkan berat badan?",
        "apa itu inflasi ekonomi?",
        "buatkan daftar belanja mingguan",
        "cara mengatasi komputer yang lemot",
        "apa warna langit saat senja?",
        "berapa jumlah provinsi di indonesia?",
        "siapa pencipta lagu indonesia raya?",
        "apa itu fotosintesis?",
        "buatkan nama brand kopi yang unik",
        "bagaimana cara bermain gitar?",
        "apa bahasa inggrisnya terima kasih?",
        "rekomendasi buku fiksi terbaik",
        "cara membuat sabun cuci piring",
        "berapa kurs dollar hari ini?",
        "nilai tukar rupiah ke dolar berapa ya?",
        "harga saham bank besar hari ini berapa?",
        "kapan waktu yang tepat untuk beli emas?",
        "bagaimana cara menukar uang rupiah ke yen?",
    ],
}


def _load_vocab() -> dict[str, list[str]]:
    vocab = {
        "motifs": list(DEFAULT_MOTIFS),
        "types": list(TYPES),
        "sizes": list(SIZES),
        "months": list(MONTHS),
        "provinces": list(DEFAULT_PROVINCES),
        "couriers": list(DEFAULT_COURIERS),
        "payments": list(DEFAULT_PAYMENTS),
    }
    if not SEED_PATH.exists():
        return vocab

    try:
        with SEED_PATH.open(encoding="utf-8") as handle:
            seed = json.load(handle)
    except (OSError, ValueError):
        return vocab

    orders = seed.get("orders") or []
    provinces = sorted({str(order["province"]).strip() for order in orders if order.get("province")})
    couriers = sorted({str(order["courier"]).strip() for order in orders if order.get("courier")})
    payments = sorted({str(order["payment"]).strip() for order in orders if order.get("payment")})
    motifs = sorted({str(order["motif"]).strip() for order in orders if order.get("motif")})

    if provinces:
        vocab["provinces"] = provinces
    if couriers:
        vocab["couriers"] = couriers
    if payments:
        vocab["payments"] = [payment.lower() for payment in payments]
    if motifs:
        merged = list(dict.fromkeys(DEFAULT_MOTIFS + motifs))
        vocab["motifs"] = [motif for motif in merged if motif != "Motif Lainnya"]
    return vocab


def _format_slots(template: str, rng: random.Random, vocab: dict[str, list[str]]) -> str:
    motif = rng.choice(vocab["motifs"])
    motif2 = rng.choice([item for item in vocab["motifs"] if item != motif])
    courier = rng.choice(vocab["couriers"])
    courier2 = rng.choice([item for item in vocab["couriers"] if item != courier])
    payment = rng.choice(vocab["payments"])
    payment2 = rng.choice([item for item in vocab["payments"] if item != payment])
    return template.format(
        type=rng.choice(vocab["types"]),
        motif=motif,
        motif2=motif2,
        size=rng.choice(vocab["sizes"]),
        month=rng.choice(vocab["months"]),
        province=rng.choice(vocab["provinces"]),
        courier=courier,
        courier2=courier2,
        payment=payment,
        payment2=payment2,
    )


def generate_dataset(seed: int = 42) -> Path:
    rng = random.Random(seed)
    vocab = _load_vocab()
    rows: list[dict[str, str]] = []
    extra_prefixes = ["tolong ", "saya mau tahu ", "coba cek ", "mohon info ", "bisa bantu ", "tolong dong "]

    for intent in INTENTS:
        target = TARGET_COUNTS[intent]
        templates = TEMPLATES[intent]
        unique: dict[str, str] = {}
        attempts = 0
        max_attempts = target * 60
        while len(unique) < target and attempts < max_attempts:
            attempts += 1
            template = templates[attempts % len(templates)] if attempts < len(templates) else rng.choice(templates)
            text = _format_slots(template, rng, vocab).strip()
            normalized = " ".join(text.split())
            if normalized and normalized not in unique:
                unique[normalized] = text
        if len(unique) < target:
            # Lengkapi dengan variasi sapaan singkat agar target tercapai.
            index = 0
            base_items = list(unique.items())
            while len(unique) < target and base_items:
                key, value = base_items[index % len(base_items)]
                prefix = extra_prefixes[(index // len(base_items)) % len(extra_prefixes)]
                candidate = " ".join(f"{prefix}{value}".split())
                if candidate not in unique:
                    unique[candidate] = candidate
                index += 1
                if index > target * 30:
                    break
        accepted = list(unique.values())[:target]
        source = "curated_oos" if intent == "di_luar_konteks" else "synthetic_from_ds_knowledge"
        for text in accepted:
            rows.append({"text": text, "intent": intent, "source": source})

    rng.shuffle(rows)
    OUTPUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    with OUTPUT_PATH.open("w", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(handle, fieldnames=["text", "intent", "source"])
        writer.writeheader()
        writer.writerows(rows)

    counts = {intent: sum(1 for row in rows if row["intent"] == intent) for intent in INTENTS}
    print(f"Dataset intent ditulis ke {OUTPUT_PATH} ({len(rows)} baris)")
    print(json.dumps(counts, indent=2))
    return OUTPUT_PATH


if __name__ == "__main__":
    generate_dataset()
