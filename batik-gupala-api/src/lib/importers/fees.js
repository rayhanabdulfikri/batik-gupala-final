// 41 komponen biaya platform TikTok Shop. Urutan dan nama disamakan dengan
// PLATFORM_FEE_COMPONENTS di client, dan urutan kolom onhold_unsettled di schema.sql.
import { bersihkanAngka } from "../cleaning/teks.js";

export const PLATFORM_FEE_COMPONENTS = [
  ["Estimasi komisi platform", "estimasi_komisi_platform"],
  ["Biaya layanan pre-order", "biaya_layanan_pre_order"],
  ["Biaya layanan Mall", "biaya_layanan_mall"],
  ["Estimasi biaya pembayaran", "estimasi_biaya_pembayaran"],
  ["Credit card installment - Handling fee", "biaya_cicilan_kartu_kredit"],
  ["Ongkir yang ditalangi penyedia jasa logistik", "ongkir_ditalangi_logistik"],
  ["Ongkir penggantian (ditanggung pembeli)", "ongkir_penggantian"],
  ["Ongkir penukaran (ditanggung pembeli)", "ongkir_penukaran"],
  ["Ongkir yang ditanggung platform", "ongkir_ditanggung_platform"],
  ["Ongkir yang ditanggung pembeli", "ongkir_ditanggung_pembeli"],
  ["Pengembalian ongkir yang dibayar pembeli", "pengembalian_ongkir_pembeli"],
  ["Ongkir pengembalian barang (yang ditanggung pembeli)", "ongkir_pengembalian_barang"],
  ["Subsidi ongkir", "subsidi_ongkir"],
  ["Biaya pengiriman sesuai jarak dari Program Horison+", "biaya_kirim_horison_plus"],
  ["Biaya layanan logistik", "biaya_layanan_logistik"],
  ["Penggantian biaya asuransi", "penggantian_biaya_asuransi"],
  ["Estimasi komisi afiliasi", "estimasi_komisi_afiliasi"],
  ["Komisi mitra afiliasi", "komisi_mitra_afiliasi"],
  ["Komisi Iklan Toko afiliasi", "komisi_iklan_toko_afiliasi"],
  ["Deposit komisi afiliasi", "deposit_komisi_afiliasi"],
  ["Pengembalian dana komisi afiliasi", "pengembalian_komisi_afiliasi"],
  ["Komisi iklan toko Mitra Afiliasi", "komisi_iklan_mitra_afiliasi"],
  ["Biaya layanan Program Bebas Ongkir", "biaya_bebas_ongkir"],
  ["Komisi dinamis", "komisi_dinamis"],
  ["Biaya layanan Program Growth Xtra", "biaya_growth_xtra"],
  ["Biaya layanan Khusus LIVE", "biaya_khusus_live"],
  ["Biaya layanan Growth Xtra Program Super", "biaya_growth_xtra_super"],
  ["Biaya pemrosesan pesanan", "biaya_pemrosesan_pesanan"],
  ["Biaya layanan Program EAMS", "biaya_program_eams"],
  ["Biaya layanan Brands Crazy Deal/Flash Sale", "biaya_crazy_deal_flash_sale"],
  ["Biaya Dilayani Tokopedia", "biaya_dilayani_tokopedia"],
  ["Biaya penanganan Dilayani Tokopedia", "biaya_penanganan_tokopedia"],
  ["Biaya program PayLater", "biaya_program_paylater"],
  ["Biaya sumber daya campaign", "biaya_campaign"],
  ["Biaya layanan penginstalan", "biaya_penginstalan"],
  ["PPh Pasal 22 dipungut", "pph_pasal_22"],
  ["Biaya layanan khusus platform", "biaya_khusus_platform"],
  ["Biaya iklan GMV Max", "biaya_iklan_gmv_max"],
  ["Voucher GMV Max", "voucher_gmv_max"],
  ["Program layanan terkelola (Pajak penjualan)", "layanan_terkelola_pajak"],
  ["Program layanan terkelola (Biaya per pesanan)", "layanan_terkelola_per_pesanan"],
];

export const ONHOLD_FEE_COLUMNS = PLATFORM_FEE_COMPONENTS.map(([, kolom]) => kolom);

// Label di file ekspor yang berbeda dengan nama resmi komponen.
const ALIASES = {
  "Biaya komisi platform": "Estimasi komisi platform",
  "Biaya Pembayaran": "Estimasi biaya pembayaran",
  "Insurance reimbursement": "Penggantian biaya asuransi",
  "Komisi Afiliasi": "Estimasi komisi afiliasi",
  "Biaya produk sesuai jarak dari Program Horison+":
    "Biaya pengiriman sesuai jarak dari Program Horison+",
};

// Komponen yang punya kolom sendiri di income_detail. Sisanya masuk income_detail.biaya_lain.
export const INCOME_FEE_COLUMNS = {
  "Estimasi komisi platform": "biaya_komisi_platform",
  "Biaya layanan pre-order": "biaya_layanan_pre_order",
  "Ongkir yang ditalangi penyedia jasa logistik": "ongkir_ditalangi_logistik",
  "Ongkir yang ditanggung platform": "ongkir_ditanggung_platform",
  "Ongkir yang ditanggung pembeli": "ongkir_ditanggung_pembeli",
  "Pengembalian ongkir yang dibayar pembeli": "pengembalian_ongkir_pembeli",
  "Ongkir pengembalian barang (yang ditanggung pembeli)": "ongkir_pengembalian_barang",
  "Biaya layanan logistik": "biaya_layanan_logistik",
  "Estimasi komisi afiliasi": "komisi_afiliasi",
  "Komisi Iklan Toko afiliasi": "komisi_iklan_toko_afiliasi",
  "Komisi dinamis": "komisi_dinamis",
  "Biaya layanan Program Growth Xtra": "biaya_growth_xtra",
  "Biaya pemrosesan pesanan": "biaya_pemrosesan_pesanan",
  "PPh Pasal 22 dipungut": "pph_pasal_22",
};

const normalizeKey = (v) => String(v ?? "").trim().toLowerCase().replace(/\s+/g, " ");
const CANONICAL = new Map(PLATFORM_FEE_COMPONENTS.map(([label]) => [normalizeKey(label), label]));
const ALIAS = new Map(Object.entries(ALIASES).map(([src, dst]) => [normalizeKey(src), dst]));

// Ambil komponen biaya dari satu baris. Kolom di luar 41 komponen diabaikan,
// komponen bernilai 0 tidak disimpan.
export function extractFeeComponents(row) {
  const totals = new Map();
  for (const [key, value] of Object.entries(row)) {
    const k = normalizeKey(key);
    const label = ALIAS.get(k) ?? CANONICAL.get(k);
    if (label) totals.set(label, (totals.get(label) ?? 0) + bersihkanAngka(value));
  }
  return Object.fromEntries([...totals].filter(([, v]) => v !== 0));
}
