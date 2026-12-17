export const ROLES = Object.freeze({
  SUPERADMIN: "superadmin",
  EXECUTIVE: "executive",
});

// Status pesanan yang muncul di ekspor TikTok Shop (bahasa Indonesia)
export const ORDER_STATUSES = ["Selesai", "Dikirim", "Dibatalkan", "Perlu dikirim"];

// Jenis file impor. Kunci disimpan di riwayat_impor.jenis, label sama dengan client.
export const IMPORT_KINDS = Object.freeze({
  orders: "Semua pesanan",
  earnings: "Pendapatan",
  unsettled: "Status pembayaran",
  productList: "Product List",
  invoice: "Biaya Iklan",
});
export const IMPORT_KIND_KEYS = Object.keys(IMPORT_KINDS);

export const IMPORT_STATUSES = ["Selesai", "Sebagian", "Gagal"];

export const IMPORT_LIMITS = Object.freeze({
  maxFiles: 10,
  maxFileSize: 25 * 1024 * 1024,
  extensions: [".xlsx", ".xls", ".csv"],
});

// Kategori awal produk. Kategori lain dibuat otomatis dari kode Seller SKU.
export const PRODUCT_TYPES = Object.freeze({ KMJ: "Kemeja", HEM: "Hem", KAIN: "Kain" });

// Teks yang harus diketik untuk DELETE /api/data.
export const CLEAR_DATA_CONFIRMATION = "KOSONGKAN DATA";
