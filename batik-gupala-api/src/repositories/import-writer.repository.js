// Menyimpan hasil parse file impor ke tabel bisnis.
// Semua fungsi menerima client transaksi (db) dari import.service, jadi satu file = satu transaksi.
// Data dikirim sebagai satu parameter JSON lalu dibuka dengan jsonb_to_recordset,
// sehingga satu file hanya butuh beberapa query, bukan satu query per baris.
import { PRODUCT_TYPES } from "../constants.js";
import { INCOME_FEE_COLUMNS, ONHOLD_FEE_COLUMNS } from "../lib/importers/fees.js";

const defs = (columns) => columns.map(([name, type]) => `${name} ${type}`).join(", ");
const names = (columns) => columns.map(([name]) => name).join(", ");
const excluded = (columns) => columns.map(([name]) => `${name} = EXCLUDED.${name}`).join(", ");
const json = (rows) => JSON.stringify(rows);
const countNew = (rows) => rows.filter((r) => r.baru).length;

// Baris dengan kunci sama di satu file: yang terakhir dipakai (sama dengan client).
function dedupe(rows, keyOf) {
  const map = new Map();
  for (const row of rows) map.set(keyOf(row), row);
  return [...map.values()];
}

// ---------------------------------------------------------------- Semua pesanan
const PESANAN_COLUMNS = [
  ["id_pesanan", "text"], ["status", "text"], ["substatus", "text"], ["jenis_pesanan", "text"],
  ["nilai_pesanan", "numeric"], ["ongkir_setelah_diskon", "numeric"], ["metode_pembayaran", "text"],
  ["waktu_dibuat", "timestamp"], ["waktu_dibayar", "timestamp"], ["waktu_siap_kirim", "timestamp"],
  ["waktu_dikirim", "timestamp"], ["waktu_diterima", "timestamp"], ["waktu_dibatalkan", "timestamp"],
  ["dibatalkan_oleh", "text"], ["alasan_batal", "text"], ["id_pelacakan", "text"],
  ["jasa_kirim", "text"], ["provinsi", "text"], ["kota", "text"],
];

const ITEM_COLUMNS = [
  ["id_pesanan", "text"], ["id_sku", "text"], ["jumlah", "integer"], ["jumlah_retur", "integer"],
  ["jenis_batal_retur", "text"], ["kanal_pesanan", "text"], ["creator_handle", "text"], ["harga_satuan", "numeric"],
  ["subtotal_sebelum_diskon", "numeric"], ["diskon_penjual", "numeric"],
  ["diskon_platform", "numeric"], ["subtotal_setelah_diskon", "numeric"],
  ["kelompok_status", "text"], ["fase_alur", "text"],
];

export async function writeOrders(db, { lines }) {
  const items = dedupe(lines, (l) => `${l.idPesanan}|${l.idSku}`);
  if (!items.length) return { diterima: 0, duplikat: 0, produkBaru: 0 };

  // SKU yang sudah ada tetap memakai Seller SKU di database, supaya penggantian
  // Seller SKU dari menu Produk tidak tertimpa saat file lama diimpor ulang.
  const { rows: existing } = await db.query(
    "SELECT id_sku, seller_sku FROM sku WHERE id_sku = ANY($1::text[])",
    [[...new Set(items.map((l) => l.idSku))]],
  );
  const sellerById = new Map(existing.map((r) => [r.id_sku, r.seller_sku]));
  const sellerSkuOf = (l) => sellerById.get(l.idSku) ?? l.sellerSku;

  // Product Name di Semua pesanan adalah sumber utama nama produk per SKU. Ekspor TikTok
  // kadang menulis nama berbeda untuk SKU ID yang sama (mis. "YELLOW BUTTER" vs
  // "BATIK BUTTER YELLOW"), jadi simpan varian yang cocok dengan nama produk di Product List.
  const { rows: daftarProduk } = await db.query("SELECT nama FROM produk");
  const namaBaku = (teks) => String(teks ?? "").trim().replace(/\s+/g, " ").toLowerCase();
  const produkBaku = new Set(daftarProduk.map((r) => namaBaku(r.nama)));
  const namaProdukPerSku = new Map();
  for (const l of items) {
    if (!l.namaProduk) continue;
    const sekarang = namaProdukPerSku.get(l.idSku);
    if (!sekarang || (!produkBaku.has(namaBaku(sekarang)) && produkBaku.has(namaBaku(l.namaProduk)))) {
      namaProdukPerSku.set(l.idSku, l.namaProduk);
    }
  }
  const katalogBaru = dedupe(
    items.filter((l) => !sellerById.get(l.idSku)),
    (l) => l.sellerSku,
  );

  await db.query(
    `INSERT INTO kategori_produk (kode, label)
     SELECT kode, label FROM jsonb_to_recordset($1::jsonb) AS x(kode text, label text)
     ON CONFLICT (kode) DO NOTHING`,
    [json(dedupe(katalogBaru, (l) => l.kodeKategori).map((l) => ({
      kode: l.kodeKategori,
      label: PRODUCT_TYPES[l.kodeKategori] ?? l.labelKategori,
    })))],
  );

  const { rowCount: produkBaru } = await db.query(
    `INSERT INTO katalog_produk (seller_sku, kode_kategori, motif, harga_jual)
     SELECT seller_sku, kode_kategori, motif, harga_jual
       FROM jsonb_to_recordset($1::jsonb)
         AS x(seller_sku text, kode_kategori text, motif text, harga_jual numeric)
     ON CONFLICT (seller_sku) DO NOTHING`,
    [json(katalogBaru.map((l) => ({
      seller_sku: l.sellerSku,
      kode_kategori: l.kodeKategori,
      motif: l.motif,
      harga_jual: l.hargaJual,
    })))],
  );

  await db.query(
    `INSERT INTO sku (id_sku, seller_sku, variasi, nama_produk)
     SELECT id_sku, seller_sku, variasi, nama_produk
       FROM jsonb_to_recordset($1::jsonb) AS x(id_sku text, seller_sku text, variasi text, nama_produk text)
     ON CONFLICT (id_sku) DO UPDATE
       SET variasi = EXCLUDED.variasi,
           seller_sku = COALESCE(sku.seller_sku, EXCLUDED.seller_sku),
           nama_produk = COALESCE(sku.nama_produk, EXCLUDED.nama_produk)`,
    [json(dedupe(items, (l) => l.idSku).map((l) => ({
      id_sku: l.idSku,
      seller_sku: sellerSkuOf(l),
      variasi: l.variasi,
      nama_produk: namaProdukPerSku.get(l.idSku) ?? null,
    })))],
  );
  // Cocokkan nama produk dulu (Product Name → produk.nama), baru SKU ID.
  await linkSkuToProdukDariNama(db);

  const pesanan = dedupe(items, (l) => l.idPesanan).map((l) => ({
    id_pesanan: l.idPesanan,
    status: l.status,
    substatus: l.substatus,
    jenis_pesanan: l.jenisPesanan,
    nilai_pesanan: l.nilaiPesanan,
    ongkir_setelah_diskon: l.ongkirSetelahDiskon,
    metode_pembayaran: l.metodePembayaran,
    waktu_dibuat: l.waktuDibuat,
    waktu_dibayar: l.waktuDibayar,
    waktu_siap_kirim: l.waktuSiapKirim,
    waktu_dikirim: l.waktuDikirim,
    waktu_diterima: l.waktuDiterima,
    waktu_dibatalkan: l.waktuDibatalkan,
    dibatalkan_oleh: l.dibatalkanOleh,
    alasan_batal: l.alasanBatal,
    id_pelacakan: l.idPelacakan,
    jasa_kirim: l.jasaKirim,
    provinsi: l.provinsi,
    kota: l.kota,
  }));
  await db.query(
    `INSERT INTO pesanan (${names(PESANAN_COLUMNS)})
     SELECT ${names(PESANAN_COLUMNS)} FROM jsonb_to_recordset($1::jsonb) AS x(${defs(PESANAN_COLUMNS)})
     ON CONFLICT (id_pesanan) DO UPDATE SET ${excluded(PESANAN_COLUMNS.slice(1))}`,
    [json(pesanan)],
  );

  const { rows: hasil } = await db.query(
    `INSERT INTO item_pesanan (${names(ITEM_COLUMNS)})
     SELECT ${names(ITEM_COLUMNS)} FROM jsonb_to_recordset($1::jsonb) AS x(${defs(ITEM_COLUMNS)})
     ON CONFLICT (id_pesanan, id_sku) DO UPDATE SET ${excluded(ITEM_COLUMNS.slice(2))}
     RETURNING (xmax = 0) AS baru`,
    [json(items.map((l) => ({
      id_pesanan: l.idPesanan,
      id_sku: l.idSku,
      jumlah: l.jumlah,
      jumlah_retur: l.jumlahRetur,
      jenis_batal_retur: l.jenisBatalRetur,
      kanal_pesanan: l.kanalPesanan,
      creator_handle: l.creatorHandle,
      harga_satuan: l.hargaSatuan,
      subtotal_sebelum_diskon: l.subtotalSebelumDiskon,
      diskon_penjual: l.diskonPenjual,
      diskon_platform: l.diskonPlatform,
      subtotal_setelah_diskon: l.subtotalSetelahDiskon,
      kelompok_status: l.kelompokStatus,
      fase_alur: l.faseAlur,
    })))],
  );

  // File Pendapatan yang diimpor lebih dulu: sambungkan ke pesanan yang baru masuk.
  await db.query(
    `UPDATE income_detail SET id_pesanan = id_transaksi
      WHERE id_pesanan IS NULL AND id_transaksi = ANY($1::text[])`,
    [pesanan.map((p) => p.id_pesanan)],
  );
  // Status pembayaran yang diimpor lebih dulu: sambungkan SKU baru ke produknya.
  await linkSkuToProduk(db);

  const diterima = countNew(hasil);
  return { diterima, duplikat: lines.length - diterima, produkBaru };
}

// ---------------------------------------------------------------- Pendapatan
const PENARIKAN_COLUMNS = [
  ["id_referensi", "text"], ["jenis_transaksi", "text"], ["waktu_permintaan", "timestamp"],
  ["waktu_keberhasilan", "timestamp"], ["total", "numeric"], ["status", "text"],
  ["rekening_bank", "text"],
];

const INCOME_COLUMNS = [
  ["id_transaksi", "text"], ["jenis_transaksi", "text"], ["waktu_pembayaran", "date"],
  ["waktu_pemesanan", "date"], ["jumlah_penyelesaian", "numeric"], ["total_pendapatan", "numeric"],
  ["total_pengembalian_dana", "numeric"], ["total_biaya", "numeric"], ["ongkir", "numeric"],
  ...Object.values(INCOME_FEE_COLUMNS).map((c) => [c, "numeric"]),
  ["biaya_lain", "jsonb"],
];

export async function writeEarnings(db, { records, withdrawals, summary, periode }) {
  const penarikan = dedupe(withdrawals, (w) => w.id_referensi);
  if (penarikan.length) {
    await db.query(
      `INSERT INTO riwayat_penarikan (${names(PENARIKAN_COLUMNS)})
       SELECT ${names(PENARIKAN_COLUMNS)} FROM jsonb_to_recordset($1::jsonb) AS x(${defs(PENARIKAN_COLUMNS)})
       ON CONFLICT (id_referensi) DO UPDATE SET ${excluded(PENARIKAN_COLUMNS.slice(1))}`,
      [json(penarikan)],
    );
  }

  const income = dedupe(records, (r) => `${r.id_transaksi}|${r.jenis_transaksi}|${r.waktu_pembayaran}`);
  let diterima = 0;
  if (income.length) {
    const cols = names(INCOME_COLUMNS);
    const { rows } = await db.query(
      `INSERT INTO income_detail (${cols}, id_pesanan)
       SELECT ${INCOME_COLUMNS.map(([n]) => `x.${n}`).join(", ")}, p.id_pesanan
         FROM jsonb_to_recordset($1::jsonb) AS x(${defs(INCOME_COLUMNS)})
         LEFT JOIN pesanan p ON p.id_pesanan = x.id_transaksi
       ON CONFLICT (id_transaksi, jenis_transaksi, waktu_pembayaran) DO UPDATE
         SET ${excluded(INCOME_COLUMNS.slice(3))}, id_pesanan = EXCLUDED.id_pesanan
       RETURNING (xmax = 0) AS baru`,
      [json(income)],
    );
    diterima = countNew(rows);
  }

  // Sambungkan ke penarikan: tanggal pembayaran = tanggal permintaan penarikan.
  // Kalau ada beberapa penarikan di tanggal yang sama, jenis Earnings didahulukan.
  await db.query(
    `UPDATE income_detail i SET id_referensi = w.id_referensi
       FROM (SELECT DISTINCT ON (waktu_permintaan::date) waktu_permintaan::date AS tanggal, id_referensi
               FROM riwayat_penarikan
              ORDER BY waktu_permintaan::date, (jenis_transaksi = 'Earnings') DESC, waktu_permintaan) w
      WHERE i.id_referensi IS NULL AND i.waktu_pembayaran = w.tanggal`,
  );

  if (periode && summary.length) {
    await db.query(
      "DELETE FROM ringkasan_pendapatan WHERE periode_mulai = $1 AND periode_selesai = $2",
      [periode.from, periode.to],
    );
    await db.query(
      `INSERT INTO ringkasan_pendapatan (periode_mulai, periode_selesai, urutan, label, tingkat, nilai)
       SELECT $2::date, $3::date, urutan, label, tingkat, nilai
         FROM jsonb_to_recordset($1::jsonb) AS x(urutan integer, label text, tingkat smallint, nilai numeric)`,
      [json(summary.map((s, i) => ({ urutan: i + 1, ...s }))), periode.from, periode.to],
    );
  }

  return {
    diterima,
    duplikat: records.length - diterima,
    penarikan: penarikan.length,
    ringkasanTersimpan: Boolean(periode && summary.length),
  };
}

// ---------------------------------------------------------------- Pemetaan SKU ke produk
// Nama produk dicocokkan tanpa membedakan huruf besar-kecil dan jumlah spasi, karena ekspor
// TikTok tidak konsisten.
const NAMA_BAKU = (kolom) => `lower(regexp_replace(btrim(${kolom}), '\\s+', ' ', 'g'))`;

// Sumber utama: Product Name di Semua pesanan (disimpan di sku.nama_produk). Dipanggil setelah
// impor Semua pesanan dan Product List, jadi urutan unggah tidak berpengaruh. Hanya mengisi SKU
// yang belum punya produk, dan SKU ID yang sudah ada tidak dibuat ulang.
async function linkSkuToProdukDariNama(db) {
  await db.query(
    `UPDATE sku s SET id_produk = p.id_produk
       FROM produk p
      WHERE s.id_produk IS NULL
        AND s.nama_produk IS NOT NULL
        AND ${NAMA_BAKU("p.nama")} = ${NAMA_BAKU("s.nama_produk")}`,
  );
}

// Pelengkap: Status pembayaran (Onhold Unsettle Order) memuat ID SKU + nama produk sekaligus.
// Dipanggil setelah impor Semua pesanan, Status pembayaran, dan Product List. Hanya mengisi SKU
// yang masih kosong, jadi hasil pencocokan nama dari Semua pesanan tetap diutamakan.
async function linkSkuToProduk(db) {
  await db.query(
    `UPDATE sku s SET id_produk = p.id_produk
       FROM onhold_unsettled o JOIN produk p ON ${NAMA_BAKU("p.nama")} = ${NAMA_BAKU("o.nama_produk")}
      WHERE s.id_sku = o.id_sku AND s.id_produk IS NULL`,
  );
}

const ONHOLD_COLUMNS = [
  ["id_transaksi", "text"], ["jenis_transaksi", "text"], ["id_pesanan", "text"],
  ["id_pesanan_terkait", "text"], ["id_sku", "text"], ["nama_produk", "text"], ["nama_sku", "text"],
  ["waktu_pembuatan_transaksi", "date"], ["estimasi_jumlah_penyelesaian", "numeric"],
  ["estimasi_waktu_penyelesaian", "text"], ["alasan_penunggakan", "text"],
  ["waktu_pemesanan", "date"], ["waktu_pengiriman", "date"], ["tanggal_pengantaran", "date"],
  ["jumlah", "integer"], ["total_pendapatan", "numeric"],
  ...ONHOLD_FEE_COLUMNS.map((c) => [c, "numeric"]),
];

export async function writeUnsettled(db, { records, waktuPengunduhan }, { namaFile }) {
  // Snapshot dengan waktu pengunduhan yang sama diganti, sisanya disimpan untuk tren.
  let snapshotDiganti = false;
  if (waktuPengunduhan) {
    const { rowCount } = await db.query(
      "DELETE FROM snapshot_onhold WHERE waktu_pengunduhan = $1",
      [waktuPengunduhan],
    );
    snapshotDiganti = rowCount > 0;
  }
  const {
    rows: [snapshot],
  } = await db.query(
    "INSERT INTO snapshot_onhold (waktu_pengunduhan, nama_file) VALUES ($1, $2) RETURNING id",
    [waktuPengunduhan, namaFile],
  );

  if (records.length) {
    await db.query(
      `INSERT INTO onhold_unsettled (id_snapshot, ${names(ONHOLD_COLUMNS)})
       SELECT $2, ${names(ONHOLD_COLUMNS)} FROM jsonb_to_recordset($1::jsonb) AS x(${defs(ONHOLD_COLUMNS)})`,
      [json(records), snapshot.id],
    );
    await linkSkuToProdukDariNama(db);
    await linkSkuToProduk(db);
  }

  // Sama dengan Product List: snapshot yang diganti dihitung duplikat, bukan data baru.
  return {
    diterima: snapshotDiganti ? 0 : records.length,
    duplikat: snapshotDiganti ? records.length : 0,
    idSnapshot: snapshot.id,
    snapshotDiganti,
  };
}

// ---------------------------------------------------------------- Invoice iklan
const INVOICE_COLUMNS = [
  ["no_invoice", "text"], ["tanggal_terbit", "date"], ["jumlah_dengan_pajak", "numeric"],
  ["jumlah_tanpa_pajak", "numeric"], ["total_pajak", "numeric"], ["nama_akun", "text"],
  ["mata_uang", "text"], ["status_invoice", "text"], ["status_pembayaran", "text"],
  ["sisa_tagihan", "numeric"], ["id_grup_invoice", "text"], ["no_laporan_transaksi", "text"],
];

export async function writeInvoices(db, { records }) {
  const invoices = dedupe(records, (r) => r.no_invoice);
  if (!invoices.length) return { diterima: 0, duplikat: 0 };
  const { rows } = await db.query(
    `INSERT INTO invoice_iklan (${names(INVOICE_COLUMNS)})
     SELECT ${names(INVOICE_COLUMNS)} FROM jsonb_to_recordset($1::jsonb) AS x(${defs(INVOICE_COLUMNS)})
     ON CONFLICT (no_invoice) DO UPDATE SET ${excluded(INVOICE_COLUMNS.slice(1))}
     RETURNING (xmax = 0) AS baru`,
    [json(invoices)],
  );
  const diterima = countNew(rows);
  return { diterima, duplikat: records.length - diterima };
}

// ---------------------------------------------------------------- Product List
const PERFORMA_COLUMNS = [
  ["id_produk", "text"], ["sumber", "text"], ["gmv", "numeric"], ["pesanan", "integer"],
  ["pesanan_sku", "integer"], ["unit_terjual", "integer"], ["est_pembeli", "integer"],
  ["aov", "numeric"], ["pengembalian_dana", "numeric"], ["impresi_produk", "bigint"],
  ["klik_produk", "bigint"], ["ctr", "numeric"], ["tambah_keranjang", "integer"],
  ["persen_tambah_keranjang", "numeric"], ["ctor", "numeric"], ["impresi_unik", "bigint"],
  ["klik_unik", "bigint"], ["ctr_unik", "numeric"], ["pembeli_tambah_keranjang", "integer"],
  ["persen_atc_unik", "numeric"], ["ctor_unik", "numeric"], ["metrik_lain", "jsonb"],
];

export async function writeProductList(db, { laporan, produk, performa }, { namaFile }) {
  // Laporan dengan periode sama diganti (performa_produk ikut terhapus lewat CASCADE).
  const { rowCount: diganti } = await db.query(
    "DELETE FROM laporan_produk WHERE periode_mulai = $1 AND periode_selesai = $2",
    [laporan.periode_mulai, laporan.periode_selesai],
  );
  const {
    rows: [baru],
  } = await db.query(
    `INSERT INTO laporan_produk
       (periode_mulai, periode_selesai, jumlah_hari, nama_file, nama_sheet, jumlah_kolom, peringatan_skema)
     VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
    [laporan.periode_mulai, laporan.periode_selesai, laporan.jumlah_hari, namaFile,
      laporan.nama_sheet, laporan.jumlah_kolom, laporan.peringatan_skema],
  );

  if (produk.length) {
    await db.query(
      `INSERT INTO produk (id_produk, nama, rentang_gmv)
       SELECT id_produk, nama, rentang_gmv
         FROM jsonb_to_recordset($1::jsonb) AS x(id_produk text, nama text, rentang_gmv text)
       ON CONFLICT (id_produk) DO UPDATE SET nama = EXCLUDED.nama, rentang_gmv = EXCLUDED.rentang_gmv`,
      [json(produk)],
    );
    await db.query(
      `INSERT INTO performa_produk (id_laporan, ${names(PERFORMA_COLUMNS)})
       SELECT $2, ${names(PERFORMA_COLUMNS)} FROM jsonb_to_recordset($1::jsonb) AS x(${defs(PERFORMA_COLUMNS)})`,
      [json(performa), baru.id],
    );
    await linkSkuToProdukDariNama(db);
    await linkSkuToProduk(db);
  }

  return {
    diterima: diganti ? 0 : produk.length,
    duplikat: diganti ? produk.length : 0,
    idLaporan: baru.id,
    laporanDiganti: diganti > 0,
  };
}
