// Port klasifikasikan_status_retur dari cleaning data/bersihkan_pesanan.py.
import { bersihkanTeks } from "./teks.js";

const SUBSTATUS_BERJALAN = new Set([
  "menunggu pengambilan",
  "menunggu pengiriman",
  "sedang transit",
  "terkirim",
]);

export function klasifikasikanStatusRetur({ status, substatus, jenisBatalRetur }) {
  const st = bersihkanTeks(status).toLowerCase();
  const sub = bersihkanTeks(substatus).toLowerCase();
  const tipe = bersihkanTeks(jenisBatalRetur).toLowerCase();

  // 1. Batal: status/substatus dibatalkan, atau jenis batal/retur berisi "cancel"
  if (st === "dibatalkan" || sub === "dibatalkan" || tipe.includes("cancel")) {
    return { kelompokStatus: "Batal", faseAlur: "Phase 1 - Batal", adaRetur: false };
  }

  // 2. Retur / refund
  if (tipe.includes("return") || tipe.includes("refund")) {
    return { kelompokStatus: "Retur / Refund", faseAlur: "Retur", adaRetur: true };
  }

  // 3. Selesai normal
  if (st === "selesai" && (sub === "selesai" || sub === "") && tipe === "") {
    return { kelompokStatus: "Selesai", faseAlur: "Phase 3 - Selesai", adaRetur: false };
  }

  // 4. Masih berjalan (proses kirim atau pengiriman)
  if (st === "perlu dikirim" || st === "dikirim" || SUBSTATUS_BERJALAN.has(sub)) {
    const faseAlur =
      st === "dikirim" || sub === "sedang transit" || sub === "terkirim"
        ? "Phase 2 - Pengiriman"
        : "Phase 1 - Proses Kirim";
    return { kelompokStatus: "Sedang Berjalan", faseAlur, adaRetur: false };
  }

  // 5. Kombinasi baru yang belum terdaftar
  return { kelompokStatus: "Lainnya", faseAlur: "Perlu Dicek", adaRetur: false };
}
