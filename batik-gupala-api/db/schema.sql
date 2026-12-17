-- =====================================================================
-- Skema database: data penjualan TikTok Shop + fitur RAG chatbot
-- Target: PostgreSQL 14+ dengan ekstensi pgvector
--
-- Catatan umum
-- 1. Semua ID dari TikTok disimpan sebagai TEXT. Panjangnya 18-19 digit,
--    jadi angkanya berubah kalau dibaca sebagai Number di JavaScript.
-- 2. Waktu dari file Excel disimpan apa adanya dalam WIB (UTC+7).
-- 3. Nilai uang dalam Rupiah. Biaya dan potongan bernilai negatif,
--    sama seperti di file asal.
-- =====================================================================

CREATE EXTENSION IF NOT EXISTS vector;

-- =====================================================================
-- BAGIAN 1. DATA BISNIS
-- =====================================================================

-- Sumber: product_list_cleaned.xlsx
CREATE TABLE produk (
  id_produk    text PRIMARY KEY,
  nama         text NOT NULL,
  rentang_gmv  text
);

-- Satu baris per produk, per sumber penjualan, per periode analisis.
CREATE TABLE performa_produk (
  id_produk                  text NOT NULL REFERENCES produk ON DELETE CASCADE,
  sumber                     text NOT NULL CHECK (sumber IN
                               ('Semua', 'LIVE penjual', 'Video penjual', 'Afiliasi', 'Kartu produk penjual')),
  periode_mulai              date NOT NULL,
  periode_selesai            date NOT NULL,
  gmv                        numeric(16,2),
  est_pembeli                integer,
  impresi_produk             bigint,
  klik_produk                bigint,
  ctr                        numeric(8,4),
  tambah_keranjang           integer,
  persen_tambah_keranjang    numeric(8,4),
  ctor                       numeric(8,4),
  impresi_unik               bigint,
  klik_unik                  bigint,
  ctr_unik                   numeric(8,4),
  pembeli_tambah_keranjang   integer,
  persen_atc_unik            numeric(8,4),
  ctor_unik                  numeric(8,4),
  metrik_lain                jsonb NOT NULL DEFAULT '{}',
  PRIMARY KEY (id_produk, sumber, periode_mulai, periode_selesai),
  CHECK (periode_selesai >= periode_mulai)
);
COMMENT ON COLUMN performa_produk.sumber IS
  'Semua = total seluruh sumber. Jangan dijumlahkan dengan sumber lain karena akan terhitung dua kali.';
COMMENT ON COLUMN performa_produk.gmv IS
  'Kolom GMV untuk sumber Semua, dan Perolehan GMV untuk sumber lainnya.';
COMMENT ON COLUMN performa_produk.ctr IS 'Dalam persen. 5.10 berarti 5,10%.';
COMMENT ON COLUMN performa_produk.metrik_lain IS
  'Metrik yang hanya ada di sebagian sumber, kuncinya nama kolom asli di Excel.';

-- Sumber: Semua_Pesanan (SKU ID, Seller SKU, Variation)
CREATE TABLE sku (
  id_sku      text PRIMARY KEY,
  id_produk   text REFERENCES produk ON DELETE SET NULL,
  seller_sku  text,
  variasi     text
);
COMMENT ON COLUMN sku.id_produk IS
  'Boleh kosong. Diisi lewat Nama produk di file Onhold, jadi belum semua SKU punya produk.';

-- Sumber: Semua_Pesanan, kolom yang nilainya sama untuk satu pesanan
CREATE TABLE pesanan (
  id_pesanan            text PRIMARY KEY,
  status                text NOT NULL,
  substatus             text,
  jenis_pesanan         text,
  nilai_pesanan         numeric(14,2),
  ongkir_setelah_diskon numeric(14,2),
  metode_pembayaran     text,
  waktu_dibuat          timestamp NOT NULL,
  waktu_dibayar         timestamp,
  waktu_siap_kirim      timestamp,
  waktu_dikirim         timestamp,
  waktu_diterima        timestamp,
  waktu_dibatalkan      timestamp,
  dibatalkan_oleh       text,
  alasan_batal          text,
  id_pelacakan          text,
  jasa_kirim            text,
  provinsi              text
);

-- Sumber: Semua_Pesanan, satu baris per SKU di dalam pesanan
CREATE TABLE item_pesanan (
  id_pesanan               text NOT NULL REFERENCES pesanan ON DELETE CASCADE,
  id_sku                   text NOT NULL REFERENCES sku,
  jumlah                   integer NOT NULL CHECK (jumlah > 0),
  jumlah_retur             integer NOT NULL DEFAULT 0,
  jenis_batal_retur        text,
  kanal_pesanan            text,
  harga_satuan             numeric(14,2),
  subtotal_sebelum_diskon  numeric(14,2),
  diskon_penjual           numeric(14,2),
  diskon_platform          numeric(14,2),
  subtotal_setelah_diskon  numeric(14,2),
  PRIMARY KEY (id_pesanan, id_sku)
);

-- Sumber: income_CLEAN_GABUNGAN.xlsx, sheet Riwayat penarikan
CREATE TABLE riwayat_penarikan (
  id_referensi        text PRIMARY KEY,
  jenis_transaksi     text,
  waktu_permintaan    date NOT NULL,
  waktu_keberhasilan  date,
  total               numeric(16,2) NOT NULL,
  status              text,
  rekening_bank       text
);
COMMENT ON COLUMN riwayat_penarikan.jenis_transaksi IS
  'Earnings = dana masuk ke saldo. Withdrawal = penarikan ke bank, bernilai negatif.';

-- Sumber: income_CLEAN_GABUNGAN.xlsx, sheet Detail pesanan
CREATE TABLE income_detail (
  id_transaksi                  text NOT NULL,
  jenis_transaksi               text NOT NULL,
  waktu_pembayaran              date NOT NULL,
  id_pesanan                    text REFERENCES pesanan ON DELETE SET NULL,
  id_referensi                  text REFERENCES riwayat_penarikan ON DELETE SET NULL,
  waktu_pemesanan               date,
  jumlah_penyelesaian           numeric(14,2) NOT NULL,
  total_pendapatan              numeric(14,2),
  total_pengembalian_dana       numeric(14,2),
  total_biaya                   numeric(14,2),
  biaya_komisi_platform         numeric(14,2),
  biaya_layanan_pre_order       numeric(14,2),
  ongkir                        numeric(14,2),
  ongkir_ditalangi_logistik     numeric(14,2),
  ongkir_ditanggung_platform    numeric(14,2),
  ongkir_ditanggung_pembeli     numeric(14,2),
  pengembalian_ongkir_pembeli   numeric(14,2),
  ongkir_pengembalian_barang    numeric(14,2),
  biaya_layanan_logistik        numeric(14,2),
  komisi_afiliasi               numeric(14,2),
  komisi_iklan_toko_afiliasi    numeric(14,2),
  komisi_dinamis                numeric(14,2),
  biaya_growth_xtra             numeric(14,2),
  biaya_pemrosesan_pesanan      numeric(14,2),
  pph_pasal_22                  numeric(14,2),
  PRIMARY KEY (id_transaksi, jenis_transaksi, waktu_pembayaran)
);
COMMENT ON COLUMN income_detail.id_transaksi IS 'Kolom ID Pesanan/Penyesuaian dari file asal.';
COMMENT ON COLUMN income_detail.id_pesanan IS
  'Diisi hanya kalau id_transaksi ada di tabel pesanan. Kosong untuk pesanan lama dan transaksi penyesuaian.';
COMMENT ON COLUMN income_detail.id_referensi IS
  'Diisi saat impor: waktu_pembayaran dicocokkan dengan waktu_permintaan di riwayat_penarikan.';
COMMENT ON COLUMN income_detail.total_pendapatan IS
  'Sudah dikurangi total_pengembalian_dana. Jangan dikurangi lagi.';
COMMENT ON COLUMN income_detail.ongkir IS
  'Subtotal dari enam kolom ongkir dan logistik sesudahnya. Jangan dijumlahkan bersama rinciannya.';

-- Sumber: Onhold_Unsettled, sheet Cleaned_Data
CREATE TABLE onhold_unsettled (
  id_pesanan                      text NOT NULL,
  id_sku                          text NOT NULL,
  jenis_transaksi                 text,
  id_pesanan_terkait              text,
  waktu_pembuatan_transaksi       date,
  estimasi_jumlah_penyelesaian    numeric(14,2),
  estimasi_waktu_penyelesaian     text,
  alasan_penunggakan              text,
  waktu_pemesanan                 date,
  waktu_pengiriman                date,
  tanggal_pengantaran             date,
  jumlah                          integer,
  total_pendapatan                numeric(14,2),
  -- 41 komponen biaya, urutannya sama dengan file asal
  estimasi_komisi_platform        numeric(14,2) NOT NULL DEFAULT 0,
  biaya_layanan_pre_order         numeric(14,2) NOT NULL DEFAULT 0,
  biaya_layanan_mall              numeric(14,2) NOT NULL DEFAULT 0,
  estimasi_biaya_pembayaran       numeric(14,2) NOT NULL DEFAULT 0,
  biaya_cicilan_kartu_kredit      numeric(14,2) NOT NULL DEFAULT 0,
  ongkir_ditalangi_logistik       numeric(14,2) NOT NULL DEFAULT 0,
  ongkir_penggantian              numeric(14,2) NOT NULL DEFAULT 0,
  ongkir_penukaran                numeric(14,2) NOT NULL DEFAULT 0,
  ongkir_ditanggung_platform      numeric(14,2) NOT NULL DEFAULT 0,
  ongkir_ditanggung_pembeli       numeric(14,2) NOT NULL DEFAULT 0,
  pengembalian_ongkir_pembeli     numeric(14,2) NOT NULL DEFAULT 0,
  ongkir_pengembalian_barang      numeric(14,2) NOT NULL DEFAULT 0,
  subsidi_ongkir                  numeric(14,2) NOT NULL DEFAULT 0,
  biaya_kirim_horison_plus        numeric(14,2) NOT NULL DEFAULT 0,
  biaya_layanan_logistik          numeric(14,2) NOT NULL DEFAULT 0,
  penggantian_biaya_asuransi      numeric(14,2) NOT NULL DEFAULT 0,
  estimasi_komisi_afiliasi        numeric(14,2) NOT NULL DEFAULT 0,
  komisi_mitra_afiliasi           numeric(14,2) NOT NULL DEFAULT 0,
  komisi_iklan_toko_afiliasi      numeric(14,2) NOT NULL DEFAULT 0,
  deposit_komisi_afiliasi         numeric(14,2) NOT NULL DEFAULT 0,
  pengembalian_komisi_afiliasi    numeric(14,2) NOT NULL DEFAULT 0,
  komisi_iklan_mitra_afiliasi     numeric(14,2) NOT NULL DEFAULT 0,
  biaya_bebas_ongkir              numeric(14,2) NOT NULL DEFAULT 0,
  komisi_dinamis                  numeric(14,2) NOT NULL DEFAULT 0,
  biaya_growth_xtra               numeric(14,2) NOT NULL DEFAULT 0,
  biaya_khusus_live               numeric(14,2) NOT NULL DEFAULT 0,
  biaya_growth_xtra_super         numeric(14,2) NOT NULL DEFAULT 0,
  biaya_pemrosesan_pesanan        numeric(14,2) NOT NULL DEFAULT 0,
  biaya_program_eams              numeric(14,2) NOT NULL DEFAULT 0,
  biaya_crazy_deal_flash_sale     numeric(14,2) NOT NULL DEFAULT 0,
  biaya_dilayani_tokopedia        numeric(14,2) NOT NULL DEFAULT 0,
  biaya_penanganan_tokopedia      numeric(14,2) NOT NULL DEFAULT 0,
  biaya_program_paylater          numeric(14,2) NOT NULL DEFAULT 0,
  biaya_campaign                  numeric(14,2) NOT NULL DEFAULT 0,
  biaya_penginstalan              numeric(14,2) NOT NULL DEFAULT 0,
  pph_pasal_22                    numeric(14,2) NOT NULL DEFAULT 0,
  biaya_khusus_platform           numeric(14,2) NOT NULL DEFAULT 0,
  biaya_iklan_gmv_max             numeric(14,2) NOT NULL DEFAULT 0,
  voucher_gmv_max                 numeric(14,2) NOT NULL DEFAULT 0,
  layanan_terkelola_pajak         numeric(14,2) NOT NULL DEFAULT 0,
  layanan_terkelola_per_pesanan   numeric(14,2) NOT NULL DEFAULT 0,
  PRIMARY KEY (id_pesanan, id_sku),
  FOREIGN KEY (id_pesanan, id_sku) REFERENCES item_pesanan ON DELETE CASCADE
);
COMMENT ON TABLE onhold_unsettled IS
  'Dana yang belum cair. Nilainya masih estimasi, jangan digabung dengan income_detail yang sudah final.';
COMMENT ON COLUMN onhold_unsettled.estimasi_waktu_penyelesaian IS
  'Berisi tanggal atau teks seperti "Dikirim + 3 hari", jadi disimpan sebagai teks.';

-- Sumber: Invoice_Iklan_TikTok_Clean.xlsx
CREATE TABLE invoice_iklan (
  no_invoice             text PRIMARY KEY,
  tanggal_terbit         date NOT NULL,
  jumlah_dengan_pajak    numeric(14,2) NOT NULL,
  jumlah_tanpa_pajak     numeric(14,2) NOT NULL,
  total_pajak            numeric(14,2) NOT NULL,
  nama_akun              text,
  mata_uang              text NOT NULL DEFAULT 'IDR',
  status_invoice         text,
  status_pembayaran      text,
  sisa_tagihan           numeric(14,2),
  id_grup_invoice        text,
  no_laporan_transaksi   text UNIQUE
);

CREATE INDEX ON sku (id_produk);
CREATE INDEX ON pesanan (waktu_dibuat);
CREATE INDEX ON pesanan (status);
CREATE INDEX ON item_pesanan (id_sku);
CREATE INDEX ON income_detail (id_pesanan);
CREATE INDEX ON income_detail (id_referensi);
CREATE INDEX ON income_detail (waktu_pembayaran);
CREATE INDEX ON invoice_iklan (tanggal_terbit);

-- =====================================================================
-- BAGIAN 2. RAG CHATBOT
-- Sekali tanya, sekali jawab. Tidak ada akun, sesi, atau riwayat chat.
-- =====================================================================

CREATE TABLE file_csv (
  id             bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nama_file      text NOT NULL UNIQUE,
  jumlah_baris   integer,
  diunggah_pada  timestamptz NOT NULL DEFAULT now()
);

-- 1536 harus sama dengan dimensi model embedding yang dipakai.
CREATE TABLE csv_chunk (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  id_file      bigint NOT NULL REFERENCES file_csv ON DELETE CASCADE,
  nomor_baris  integer,
  konten       text NOT NULL,
  embedding    vector(1536) NOT NULL
);
COMMENT ON COLUMN csv_chunk.nomor_baris IS
  'Nomor baris di CSV. Kosong kalau konten berupa ringkasan, misalnya total penjualan per bulan.';

CREATE INDEX ON csv_chunk (id_file);

-- Contoh pencarian untuk satu pertanyaan ($1 = embedding pertanyaan):
--   SELECT f.nama_file, c.nomor_baris, c.konten
--   FROM csv_chunk c JOIN file_csv f ON f.id = c.id_file
--   ORDER BY c.embedding <=> $1
--   LIMIT 5;