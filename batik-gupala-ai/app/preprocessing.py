"""Pembersihan teks & augmentasi yang dipakai bersama oleh training dan inferensi."""

import random
import re

SLANG_MAP = {
    "gk": "tidak",
    "gak": "tidak",
    "ga": "tidak",
    "nggak": "tidak",
    "ngga": "tidak",
    "engga": "tidak",
    "enggak": "tidak",
    "tdk": "tidak",
    "brp": "berapa",
    "brapa": "berapa",
    "hrg": "harga",
    "dmn": "dimana",
    "blh": "boleh",
    "bs": "bisa",
    "sy": "saya",
    "aq": "aku",
    "gw": "saya",
    "gue": "saya",
    "udh": "sudah",
    "udah": "sudah",
    "dah": "sudah",
    "blm": "belum",
    "blum": "belum",
    "bgt": "banget",
    "bgtt": "banget",
    "kk": "kak",
    "ka": "kak",
    "tp": "tapi",
    "tpi": "tapi",
    "krn": "karena",
    "karna": "karena",
    "dgn": "dengan",
    "dg": "dengan",
    "utk": "untuk",
    "untk": "untuk",
    "jd": "jadi",
    "jg": "juga",
    "sm": "sama",
    "pesen": "pesan",
    "ord": "order",
    "ongkir": "ongkos kirim",
    "refund": "pengembalian dana",
    "retur": "kembali",
    "tokonya": "toko",
    "barangnya": "barang",
    "pesanannya": "pesanan",
    "ukurannya": "ukuran",
    "harganya": "harga",
    "bahannya": "bahan",
    "warnanya": "warna",
}

# Sinonim ringan untuk augmentasi data latih (hanya di data train).
SYNONYMS = {
    "harga": ["bandrol", "tarif"],
    "kemeja": ["baju", "atasan"],
    "kain": ["kain"],
    "kirim": ["antar"],
    "dikirim": ["diantar"],
    "pengiriman": ["pengantaran"],
    "pesan": ["order"],
    "memesan": ["mengorder"],
    "pesanan": ["order"],
    "rusak": ["cacat"],
    "lambat": ["lama"],
    "ukuran": ["size"],
    "bagaimana": ["gimana"],
    "bisa": ["dapat"],
    "beli": ["order"],
    "tanya": ["nanya"],
    "mau": ["ingin"],
    "kak": ["kakak"],
    "sudah": ["udah"],
    "belum": ["blm"],
    "cara": ["tata cara"],
}

_URL_RE = re.compile(r"https?://\S+|www\.\S+")
_EMAIL_RE = re.compile(r"\S+@\S+")
_NON_ALNUM_RE = re.compile(r"[^a-z0-9\s]")
_REPEAT_RE = re.compile(r"(.)\1{2,}")
_SPACE_RE = re.compile(r"\s+")


def clean_text(text: object) -> str:
    """Normalisasi teks Bahasa Indonesia untuk klasifikasi."""
    value = "" if text is None else str(text)
    value = value.lower()
    value = _URL_RE.sub(" ", value)
    value = _EMAIL_RE.sub(" ", value)
    value = _NON_ALNUM_RE.sub(" ", value)
    value = _REPEAT_RE.sub(r"\1", value)
    tokens: list[str] = []
    for raw_token in value.split():
        mapped = SLANG_MAP.get(raw_token, raw_token)
        tokens.extend(mapped.split())
    return _SPACE_RE.sub(" ", " ".join(tokens)).strip()


def clean_texts(texts) -> list[str]:
    """Versi batch dari clean_text (dipakai di dalam Pipeline scikit-learn)."""
    return [clean_text(text) for text in texts]


def augment_text(text: str, rng: random.Random) -> str:
    """Augmentasi ringan: sinonim, typo karakter, dan hapus kata (data train saja)."""
    tokens = clean_text(text).split()
    if len(tokens) < 2:
        return " ".join(tokens)

    augmented: list[str] = []
    for token in tokens:
        roll = rng.random()
        if token in SYNONYMS and roll < 0.35:
            augmented.append(rng.choice(SYNONYMS[token]))
        elif roll > 0.96:
            # hapus kata sesekali
            continue
        elif len(token) > 4 and roll > 0.90:
            idx = rng.randrange(1, len(token) - 1)
            chars = list(token)
            chars[idx], chars[idx + 1] = chars[idx + 1], chars[idx]
            augmented.append("".join(chars))
        else:
            augmented.append(token)

    result = " ".join(augmented).strip()
    return result or " ".join(tokens)
