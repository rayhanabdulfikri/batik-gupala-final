-- =====================================================================
-- Skema database: Gupala Business Hub (data penjualan TikTok Shop,
-- data yang diisi pengguna, dan fitur RAG chatbot)
-- Target: PostgreSQL 14+ dengan ekstensi pgvector
--
-- Catatan umum
-- 1. Semua ID dari TikTok disimpan sebagai TEXT. Panjangnya 18-19 digit,
--    jadi angkanya berubah kalau dibaca sebagai Number di JavaScript.
-- 2. Waktu dari file Excel disimpan apa adanya dalam WIB (UTC+7) dengan
--    tipe date atau timestamp. Waktu yang dibuat aplikasi memakai timestamptz.
-- 3. Nilai uang dalam Rupiah. Biaya dan potongan bernilai negatif,
--    sama seperti di file asal.
-- =====================================================================

CREATE EXTENSION IF NOT EXISTS vector;

-- =====================================================================
-- BAGIAN 1. PENGGUNA, SESI, DAN PENGATURAN
-- =====================================================================

-- Tabel user, session, account, dan verification dipakai Better Auth.
-- Nama tabel dan kolomnya mengikuti default Better Auth, jadi tidak berbahasa Indonesia.
-- Kalau versi Better Auth berubah, cek dengan: npx @better-auth/cli generate
CREATE TABLE "user" (
  id               text PRIMARY KEY,
  name             text NOT NULL,
  email            text NOT NULL UNIQUE,
  "emailVerified"  boolean NOT NULL DEFAULT false,
  image            text,
  "createdAt"      timestamptz NOT NULL DEFAULT now(),
  "updatedAt"      timestamptz NOT NULL DEFAULT now(),
  role             text NOT NULL DEFAULT 'executive' CHECK (role IN ('superadmin', 'executive')),
  status           text NOT NULL DEFAULT 'Aktif' CHECK (status IN ('Aktif', 'Diundang', 'Nonaktif')),
  dilindungi       boolean NOT NULL DEFAULT false
);
COMMENT ON COLUMN "user".role IS
  'superadmin = boleh mengelola data (impor, riwayat impor, kualitas data, kosongkan data). '
  'Diisi lewat SQL, pengguna tidak bisa menentukan role sendiri saat sign up.';
COMMENT ON COLUMN "user".dilindungi IS
  'Akun yang tidak boleh dihapus, dinonaktifkan, atau diubah perannya.';

CREATE TABLE session (
  id           text PRIMARY KEY,
  "expiresAt"  timestamptz NOT NULL,
  token        text NOT NULL UNIQUE,
  "createdAt"  timestamptz NOT NULL DEFAULT now(),
  "updatedAt"  timestamptz NOT NULL DEFAULT now(),
  "ipAddress"  text,
  "userAgent"  text,
  "userId"     text NOT NULL REFERENCES "user" (id) ON DELETE CASCADE
);
CREATE INDEX ON session ("userId");

CREATE TABLE account (
  id                       text PRIMARY KEY,
  "accountId"              text NOT NULL,
  "providerId"             text NOT NULL,
  "userId"                 text NOT NULL REFERENCES "user" (id) ON DELETE CASCADE,
  "accessToken"            text,
  "refreshToken"           text,
  "idToken"                text,
  "accessTokenExpiresAt"   timestamptz,
  "refreshTokenExpiresAt"  timestamptz,
  scope                    text,
  password                 text,
  "createdAt"              timestamptz NOT NULL DEFAULT now(),
  "updatedAt"              timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON account ("userId");

CREATE TABLE verification (
  id           text PRIMARY KEY,
  identifier   text NOT NULL,
  value        text NOT NULL,
  "expiresAt"  timestamptz NOT NULL,
  "createdAt"  timestamptz NOT NULL DEFAULT now(),
  "updatedAt"  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE preferensi_pengguna (
  id_pengguna            text PRIMARY KEY REFERENCES "user" (id) ON DELETE CASCADE,
  ringkasan_harian       boolean NOT NULL DEFAULT true,
  peringatan_impor       boolean NOT NULL DEFAULT true,
  peringatan_hpp_rendah  boolean NOT NULL DEFAULT true,
  dua_faktor             boolean NOT NULL DEFAULT true,
  mata_uang              text NOT NULL DEFAULT 'IDR' CHECK (mata_uang IN ('IDR', 'USD')),
  zona_waktu             text NOT NULL DEFAULT 'auto',
  bahasa                 text NOT NULL DEFAULT 'id' CHECK (bahasa IN ('id', 'en'))
);
COMMENT ON COLUMN preferensi_pengguna.zona_waktu IS
  'auto = ikut browser, atau nama zona IANA seperti Asia/Jakarta.';

-- Pengaturan toko. Tabel ini hanya punya satu baris.
CREATE TABLE pengaturan_toko (
  id                  boolean PRIMARY KEY DEFAULT true CHECK (id),
  nama_bisnis         text NOT NULL CHECK (char_length(nama_bisnis) >= 3),
  tagline             text,
  email               text NOT NULL,
  telepon             text,
  handle_toko         text,
  anggaran_iklan      numeric(16,2) NOT NULL DEFAULT 0,
  ambang_roas_rendah  numeric(5,2) NOT NULL DEFAULT 1 CHECK (ambang_roas_rendah BETWEEN 0.5 AND 20),
  sumber_data         text NOT NULL DEFAULT 'empty' CHECK (sumber_data IN ('empty', 'dummy', 'import')),
  diperbarui_pada     timestamptz NOT NULL DEFAULT now()
);
COMMENT ON COLUMN pengaturan_toko.sumber_data IS
  'empty = belum ada data, dummy = data demo dari POST /data/dummy, import = data dari file asli.';

INSERT INTO pengaturan_toko (nama_bisnis, tagline, email, telepon, handle_toko)
VALUES ('Batik Gupala', 'Penjaga Warisan Budaya Nusantara', 'halo@batikgupala.id',
        '0812-0000-0000', '@batikgupala');

-- =====================================================================
-- BAGIAN 2. DATA BISNIS DARI FILE TIKTOK SHOP
-- =====================================================================

-- Kategori produk. Tiga kategori awal, penjual bisa menambah dari menu Produk.
CREATE TABLE kategori_produk (
  kode   text PRIMARY KEY CHECK (kode = upper(kode)),
  label  text NOT NULL
);
INSERT INTO kategori_produk (kode, label) VALUES
  ('KMJ', 'Kemeja'),
  ('HEM', 'Hem'),
  ('KAIN', 'Kain');

-- Katalog produk per Seller SKU. HPP diisi manual di menu Produk.
-- Baris baru dibuat otomatis saat impor Semua_Pesanan menemukan Seller SKU baru.
CREATE TABLE katalog_produk (
  seller_sku       text PRIMARY KEY,
  kode_kategori    text NOT NULL REFERENCES kategori_produk ON UPDATE CASCADE,
  motif            text,
  harga_jual       numeric(14,2) NOT NULL DEFAULT 0 CHECK (harga_jual >= 0),
  hpp              numeric(14,2) NOT NULL DEFAULT 0 CHECK (hpp >= 0),
  hpp_dummy        boolean NOT NULL DEFAULT false,
  aktif            boolean NOT NULL DEFAULT true,
  diperbarui_pada  timestamptz NOT NULL DEFAULT now()
);
COMMENT ON COLUMN katalog_produk.seller_sku IS
  'Seller SKU dengan spasi berlebih dirapikan. Formatnya kode kategori lalu motif, misalnya KMJ-MARTANDA ...';
COMMENT ON COLUMN katalog_produk.harga_jual IS
  'Saat dibuat otomatis: harga satuan dikurangi diskon penjual per unit. API menolak nilai 0 dari input pengguna.';
COMMENT ON COLUMN katalog_produk.hpp IS
  '0 berarti HPP belum diisi. Laba kotor produk itu belum akurat dan muncul di Kualitas Data.';
COMMENT ON COLUMN katalog_produk.hpp_dummy IS 'true kalau HPP berasal dari data demo, bukan isian penjual.';

-- Sumber: product_list_cleaned.xlsx
CREATE TABLE produk (
  id_produk    text PRIMARY KEY,
  nama         text NOT NULL,
  rentang_gmv  text
);

-- Satu baris per file Product List yang diimpor. Periode diambil dari sel A1.
CREATE TABLE laporan_produk (
  id                bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  periode_mulai     date NOT NULL,
  periode_selesai   date NOT NULL,
  jumlah_hari       integer,
  nama_file         text NOT NULL,
  nama_sheet        text NOT NULL DEFAULT 'Sheet1',
  jumlah_kolom      integer,
  peringatan_skema  text,
  diimpor_pada      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (periode_mulai, periode_selesai),
  CHECK (periode_selesai >= periode_mulai)
);
COMMENT ON TABLE laporan_produk IS
  'Impor ulang dengan periode yang sama menggantikan laporan lama. Periode berbeda disimpan terpisah.';

-- Satu baris per laporan, per produk, per sumber penjualan.
CREATE TABLE performa_produk (
  id_laporan                 bigint NOT NULL REFERENCES laporan_produk ON DELETE CASCADE,
  id_produk                  text NOT NULL REFERENCES produk ON DELETE CASCADE,
  sumber                     text NOT NULL CHECK (sumber IN
                               ('Semua', 'LIVE penjual', 'Video penjual', 'Afiliasi', 'Kartu produk penjual')),
  gmv                        numeric(16,2),
  pesanan                    integer,
  pesanan_sku                integer,
  unit_terjual               integer,
  est_pembeli                integer,
  aov                        numeric(14,2),
  pengembalian_dana          numeric(16,2),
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
  PRIMARY KEY (id_laporan, id_produk, sumber)
);
COMMENT ON COLUMN performa_produk.sumber IS
  'Semua = total seluruh sumber. Jangan dijumlahkan dengan sumber lain karena akan terhitung dua kali.';
COMMENT ON COLUMN performa_produk.gmv IS
  'Kolom GMV untuk sumber Semua, dan Perolehan GMV untuk sumber lainnya.';
COMMENT ON COLUMN performa_produk.pengembalian_dana IS 'Hanya ada untuk sumber Semua.';
COMMENT ON COLUMN performa_produk.ctr IS 'Dalam persen. 5.10 berarti 5,10%.';
COMMENT ON COLUMN performa_produk.metrik_lain IS
  'Metrik yang hanya ada di sebagian sumber (jumlah LIVE, jumlah video, kreator harian, metrik tab toko, '
  'GMV langsung/tidak langsung). Kuncinya nama field parser Product List, misalnya liveCount.';

-- Sumber: Semua_Pesanan (SKU ID, Seller SKU, Variation, Product Name)
CREATE TABLE sku (
  id_sku      text PRIMARY KEY,
  id_produk   text REFERENCES produk ON DELETE SET NULL,
  seller_sku  text REFERENCES katalog_produk ON UPDATE CASCADE ON DELETE SET NULL,
  variasi     text,
  nama_produk text
);
COMMENT ON COLUMN sku.id_produk IS
  'Boleh kosong. Diisi dari Product Name di Semua pesanan yang cocok dengan produk.nama, lalu dilengkapi Nama produk di file Onhold.';
COMMENT ON COLUMN sku.nama_produk IS
  'Nama produk TikTok dari kolom Product Name di Semua pesanan; sumber pencocokan SKU ke produk.';
COMMENT ON COLUMN sku.seller_sku IS
  'Mengganti Seller SKU di katalog_produk ikut mengubah kolom ini, jadi pesanan tetap tersambung ke HPP.';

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
  provinsi              text,
  kota                  text
);
COMMENT ON COLUMN pesanan.provinsi IS
  'Sudah dibakukan ke bahasa Indonesia saat impor (West Java -> Jawa Barat). Kosong kalau tidak tercatat.';
COMMENT ON COLUMN pesanan.kota IS
  'Kolom Regency and City yang sudah dibakukan: tanpa Regency/City/Kab./Kota, arah dalam bahasa Indonesia.';
COMMENT ON COLUMN pesanan.jenis_pesanan IS
  'Normal atau Pre-order. Pre-order yang dibatalkan tercatat Cancel walau berakhir sebagai retur.';

-- Sumber: Semua_Pesanan, satu baris per SKU di dalam pesanan
CREATE TABLE item_pesanan (
  id_pesanan               text NOT NULL REFERENCES pesanan ON DELETE CASCADE,
  id_sku                   text NOT NULL REFERENCES sku,
  jumlah                   integer NOT NULL CHECK (jumlah > 0),
  jumlah_retur             integer NOT NULL DEFAULT 0 CHECK (jumlah_retur BETWEEN 0 AND jumlah),
  jenis_batal_retur        text,
  kanal_pesanan            text,
  creator_handle           text,
  harga_satuan             numeric(14,2),
  subtotal_sebelum_diskon  numeric(14,2),
  diskon_penjual           numeric(14,2),
  diskon_platform          numeric(14,2),
  subtotal_setelah_diskon  numeric(14,2),
  kelompok_status          text CHECK (kelompok_status IN
                             ('Batal', 'Retur / Refund', 'Selesai', 'Sedang Berjalan', 'Lainnya')),
  fase_alur                text,
  PRIMARY KEY (id_pesanan, id_sku)
);
COMMENT ON COLUMN item_pesanan.kelompok_status IS
  'Hasil klasifikasi saat impor dari status, substatus, dan jenis batal/retur (port bersihkan_pesanan.py). '
  'Lainnya berarti kombinasi status baru yang perlu dicek.';
COMMENT ON COLUMN item_pesanan.fase_alur IS
  'Phase 1 - Batal, Phase 1 - Proses Kirim, Phase 2 - Pengiriman, Phase 3 - Selesai, Retur, atau Perlu Dicek.';

-- Sumber: income_CLEAN_GABUNGAN.xlsx, sheet Riwayat penarikan
CREATE TABLE riwayat_penarikan (
  id_referensi        text PRIMARY KEY,
  jenis_transaksi     text,
  waktu_permintaan    timestamp NOT NULL,
  waktu_keberhasilan  timestamp,
  total               numeric(16,2) NOT NULL,
  status              text,
  rekening_bank       text
);
COMMENT ON COLUMN riwayat_penarikan.jenis_transaksi IS
  'Earnings = dana masuk ke saldo. Withdrawal = penarikan ke bank, bernilai negatif.';
COMMENT ON COLUMN riwayat_penarikan.waktu_permintaan IS
  'Kalau file hanya berisi tanggal, jamnya diisi 00:00:00.';

-- Sumber: income_CLEAN_GABUNGAN.xlsx, sheet Laporan
-- Ringkasan bertingkat (Total pendapatan, Total biaya, dan rinciannya).
CREATE TABLE ringkasan_pendapatan (
  periode_mulai    date NOT NULL,
  periode_selesai  date NOT NULL,
  urutan           integer NOT NULL,
  label            text NOT NULL,
  tingkat          smallint NOT NULL CHECK (tingkat BETWEEN 0 AND 3),
  nilai            numeric(16,2) NOT NULL,
  PRIMARY KEY (periode_mulai, periode_selesai, urutan)
);
COMMENT ON COLUMN ringkasan_pendapatan.urutan IS 'Urutan baris di sheet, supaya tampilan bertingkatnya sama.';
COMMENT ON COLUMN ringkasan_pendapatan.tingkat IS
  '0 = judul kelompok (kolom B), 1-3 = rincian di kolom C sampai E.';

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
  biaya_lain                    jsonb NOT NULL DEFAULT '{}',
  PRIMARY KEY (id_transaksi, jenis_transaksi, waktu_pembayaran)
);
COMMENT ON COLUMN income_detail.id_transaksi IS 'Kolom ID Pesanan/Penyesuaian dari file asal.';
COMMENT ON COLUMN income_detail.id_pesanan IS
  'Diisi hanya kalau id_transaksi ada di tabel pesanan. Kosong untuk pesanan lama dan transaksi penyesuaian.';
COMMENT ON COLUMN income_detail.id_referensi IS
  'Diisi saat impor: waktu_pembayaran dicocokkan dengan waktu_permintaan::date di riwayat_penarikan.';
COMMENT ON COLUMN income_detail.total_pendapatan IS
  'Sudah dikurangi total_pengembalian_dana. Jangan dikurangi lagi.';
COMMENT ON COLUMN income_detail.ongkir IS
  'Subtotal dari enam kolom ongkir dan logistik sesudahnya. Jangan dijumlahkan bersama rinciannya.';
COMMENT ON COLUMN income_detail.biaya_lain IS
  'Komponen dari 41 biaya platform yang tidak punya kolom sendiri di tabel ini. '
  'Kuncinya nama komponen resmi (PLATFORM_FEE_COMPONENTS di client), nilainya angka. Nilai 0 tidak disimpan.';

-- Satu baris per file Onhold/Status pembayaran yang diimpor.
-- Setiap file adalah potret dana tertahan pada waktu pengunduhannya.
CREATE TABLE snapshot_onhold (
  id                 bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  waktu_pengunduhan  timestamp UNIQUE,
  nama_file          text NOT NULL,
  diimpor_pada       timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE snapshot_onhold IS
  'Impor ulang dengan waktu pengunduhan yang sama menggantikan snapshot lama. '
  'Piutang saat ini = snapshot terbaru. Snapshot lama dipakai untuk grafik tren piutang.';

-- Sumber: Onhold_Unsettled, sheet Cleaned_Data
CREATE TABLE onhold_unsettled (
  id                              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  id_snapshot                     bigint NOT NULL REFERENCES snapshot_onhold ON DELETE CASCADE,
  id_transaksi                    text,
  jenis_transaksi                 text,
  id_pesanan                      text NOT NULL,
  id_pesanan_terkait              text,
  id_sku                          text,
  nama_produk                     text,
  nama_sku                        text,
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
  layanan_terkelola_per_pesanan   numeric(14,2) NOT NULL DEFAULT 0
);
COMMENT ON TABLE onhold_unsettled IS
  'Dana yang belum cair. Nilainya masih estimasi, jangan digabung dengan income_detail yang sudah final.';
COMMENT ON COLUMN onhold_unsettled.id_transaksi IS 'Kolom ID Pesanan/Penyesuaian dari file asal.';
COMMENT ON COLUMN onhold_unsettled.id_pesanan IS
  'ID pesanan terkait kalau ada, kalau tidak sama dengan id_transaksi. Sengaja tanpa foreign key: '
  'pesanan lama dan transaksi penyesuaian tidak ada di tabel pesanan.';
COMMENT ON COLUMN onhold_unsettled.id_sku IS 'Kosong untuk transaksi penyesuaian.';
COMMENT ON COLUMN onhold_unsettled.nama_produk IS 'Dipakai saat impor untuk mengisi sku.id_produk.';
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

CREATE INDEX ON katalog_produk (kode_kategori);
CREATE INDEX ON performa_produk (id_produk);
CREATE INDEX ON sku (id_produk);
CREATE INDEX ON sku (seller_sku);
CREATE INDEX ON pesanan (waktu_dibuat);
CREATE INDEX ON pesanan (status);
CREATE INDEX ON item_pesanan (id_sku);
CREATE INDEX ON income_detail (id_pesanan);
CREATE INDEX ON income_detail (id_referensi);
CREATE INDEX ON income_detail (waktu_pembayaran);
CREATE INDEX ON onhold_unsettled (id_snapshot);
CREATE INDEX ON onhold_unsettled (id_pesanan);
CREATE INDEX ON invoice_iklan (tanggal_terbit);

-- =====================================================================
-- BAGIAN 3. DATA YANG DICATAT PENGGUNA
-- =====================================================================

CREATE TABLE pengeluaran (
  id               bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  tanggal          date NOT NULL,
  kategori         text NOT NULL,
  keterangan       text NOT NULL CHECK (char_length(keterangan) >= 3),
  jumlah           numeric(14,2) NOT NULL CHECK (jumlah >= 1000),
  is_dummy         boolean NOT NULL DEFAULT false,
  dibuat_oleh      text REFERENCES "user" (id) ON DELETE SET NULL,
  dibuat_pada      timestamptz NOT NULL DEFAULT now(),
  diperbarui_pada  timestamptz NOT NULL DEFAULT now()
);
COMMENT ON COLUMN pengeluaran.kategori IS
  'Belum diberi CHECK: daftar kategori di API_CONTRACT.md dan src/utils/constants.js masih berbeda.';
COMMENT ON COLUMN pengeluaran.jumlah IS 'Bernilai positif, berbeda dengan biaya platform dari file TikTok.';

CREATE TABLE kampanye (
  id                bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nama              text NOT NULL,
  channel           text,
  status            text NOT NULL CHECK (status IN ('Aktif', 'Selesai', 'Dijeda')),
  tanggal_mulai     date NOT NULL,
  tanggal_selesai   date NOT NULL,
  biaya             numeric(14,2) NOT NULL DEFAULT 0 CHECK (biaya >= 0),
  pendapatan_iklan  numeric(14,2) NOT NULL DEFAULT 0 CHECK (pendapatan_iklan >= 0),
  is_dummy          boolean NOT NULL DEFAULT false,
  dibuat_oleh       text REFERENCES "user" (id) ON DELETE SET NULL,
  dibuat_pada       timestamptz NOT NULL DEFAULT now(),
  diperbarui_pada   timestamptz NOT NULL DEFAULT now(),
  CHECK (tanggal_selesai >= tanggal_mulai)
);
COMMENT ON TABLE kampanye IS
  'Biaya dan pendapatan dibagi rata per hari aktif. Kalau ada invoice_iklan pada periode yang sama, '
  'biaya iklan diambil dari invoice dan kampanye hanya dipakai untuk pendapatan iklan (ROAS).';
COMMENT ON COLUMN kampanye.channel IS 'Contoh: Video, LIVE, Product cards.';

CREATE INDEX ON pengeluaran (tanggal);
CREATE INDEX ON kampanye (tanggal_mulai, tanggal_selesai);

-- =====================================================================
-- BAGIAN 4. RIWAYAT IMPOR, AKTIVITAS, LAPORAN, DAN INSIGHT
-- =====================================================================

CREATE TABLE riwayat_impor (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  waktu        timestamptz NOT NULL DEFAULT now(),
  jenis        text CHECK (jenis IN ('orders', 'earnings', 'unsettled', 'productList', 'invoice')),
  nama_file    text NOT NULL,
  ukuran_byte  integer,
  diterima     integer NOT NULL DEFAULT 0,
  duplikat     integer NOT NULL DEFAULT 0,
  ditolak      integer NOT NULL DEFAULT 0,
  status       text NOT NULL CHECK (status IN ('Selesai', 'Sebagian', 'Gagal')),
  pesan_galat  text,
  kualitas     jsonb NOT NULL DEFAULT '{}',
  id_pengguna  text REFERENCES "user" (id) ON DELETE SET NULL
);
COMMENT ON COLUMN riwayat_impor.jenis IS
  'orders = Semua pesanan, earnings = Pendapatan, unsettled = Status pembayaran, '
  'productList = Product List, invoice = Biaya Iklan. Kosong kalau jenis file tidak dikenali.';
COMMENT ON COLUMN riwayat_impor.pesan_galat IS 'Alasan kalau seluruh file ditolak, misalnya kolom wajib tidak ada.';
COMMENT ON COLUMN riwayat_impor.kualitas IS
  'Profil kualitas file saat diimpor (port cek_kualitas.py): nilai kosong per kolom, duplikat baris, '
  'distribusi status, wilayah yang belum baku, dan kejanggalan Quantity/retur.';

CREATE TABLE baris_ditolak_impor (
  id_impor     bigint NOT NULL REFERENCES riwayat_impor ON DELETE CASCADE,
  sheet        text NOT NULL DEFAULT '',
  nomor_baris  integer NOT NULL,
  alasan       text NOT NULL,
  PRIMARY KEY (id_impor, sheet, nomor_baris)
);
COMMENT ON COLUMN baris_ditolak_impor.sheet IS
  'Nama sheet untuk file dengan beberapa sheet (Pendapatan). Kosong untuk file satu sheet.';
COMMENT ON COLUMN baris_ditolak_impor.nomor_baris IS 'Nomor baris di Excel, dihitung dari 1 termasuk header.';

-- Log aktivitas untuk kartu Aktivitas terbaru dan sumber notifikasi.
CREATE TABLE aktivitas (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  waktu        timestamptz NOT NULL DEFAULT now(),
  judul        text NOT NULL,
  detail       text,
  level        text NOT NULL DEFAULT 'info' CHECK (level IN ('info', 'sukses', 'peringatan', 'galat')),
  id_pengguna  text REFERENCES "user" (id) ON DELETE SET NULL
);
COMMENT ON COLUMN aktivitas.level IS 'Menentukan warna bullet di client, supaya tidak menebak dari judul.';

-- Satu baris per aktivitas per penerima. Belum dibaca kalau dibaca_pada kosong.
CREATE TABLE notifikasi (
  id_aktivitas  bigint NOT NULL REFERENCES aktivitas ON DELETE CASCADE,
  id_pengguna   text NOT NULL REFERENCES "user" (id) ON DELETE CASCADE,
  dibaca_pada   timestamptz,
  PRIMARY KEY (id_aktivitas, id_pengguna)
);

-- Laporan keuangan yang disimpan (GET/POST /reports).
CREATE TABLE laporan (
  id               bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  judul            text NOT NULL,
  periode_mulai    date NOT NULL,
  periode_selesai  date NOT NULL,
  isi              jsonb NOT NULL,
  dibuat_oleh      text REFERENCES "user" (id) ON DELETE SET NULL,
  dibuat_pada      timestamptz NOT NULL DEFAULT now(),
  CHECK (periode_selesai >= periode_mulai)
);
COMMENT ON COLUMN laporan.isi IS
  'Snapshot angka laporan saat disimpan, supaya tidak berubah walau data diimpor ulang.';

-- Hasil Gen AI (GET/POST /insights). Angka dihitung server, model hanya menulis narasi.
CREATE TABLE insight (
  id               bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  fokus            text NOT NULL CHECK (fokus IN ('summary', 'product', 'ads', 'profit')),
  periode_mulai    date NOT NULL,
  periode_selesai  date NOT NULL,
  judul            text NOT NULL,
  ringkasan        text NOT NULL,
  poin             text[] NOT NULL DEFAULT '{}',
  dibuat_oleh      text REFERENCES "user" (id) ON DELETE SET NULL,
  dibuat_pada      timestamptz NOT NULL DEFAULT now(),
  CHECK (periode_selesai >= periode_mulai)
);

CREATE INDEX ON riwayat_impor (waktu);
CREATE INDEX ON aktivitas (waktu);
CREATE INDEX ON notifikasi (id_pengguna) WHERE dibaca_pada IS NULL;
CREATE INDEX ON laporan (dibuat_pada);
CREATE INDEX ON insight (dibuat_pada);

-- =====================================================================
-- BAGIAN 5. RAG CHATBOT
-- Sekali tanya, sekali jawab. Tidak ada sesi atau riwayat chat.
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
