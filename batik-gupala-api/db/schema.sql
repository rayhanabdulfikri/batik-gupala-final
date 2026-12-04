-- Batik Gupala Dashboard — skema awal PostgreSQL
-- Sumber data: ekspor CSV TikTok Shop (Semua pesanan, Pendapatan/Detail pesanan).
-- Semua nominal dalam Rupiah (BIGINT). ID pesanan/SKU disimpan sebagai TEXT
-- karena 18 digit melebihi batas angka aman JavaScript.
-- Kolom identitas pembeli (nama, telepon, alamat) sengaja TIDAK disimpan.

CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ---------------------------------------------------------------
-- Better Auth (nama tabel & kolom mengikuti default Better Auth)
-- Jika versi Better Auth berubah, cek dengan: npx @better-auth/cli generate
-- ---------------------------------------------------------------
CREATE TABLE "user" (
  id              TEXT PRIMARY KEY,
  name            TEXT NOT NULL,
  email           TEXT NOT NULL UNIQUE,
  "emailVerified" BOOLEAN NOT NULL DEFAULT FALSE,
  image           TEXT,
  "createdAt"     TIMESTAMPTZ NOT NULL DEFAULT now(),
  "updatedAt"     TIMESTAMPTZ NOT NULL DEFAULT now(),
  role            TEXT NOT NULL DEFAULT 'executive'
                  CHECK (role IN ('master_admin', 'executive'))
);

CREATE TABLE session (
  id          TEXT PRIMARY KEY,
  "expiresAt" TIMESTAMPTZ NOT NULL,
  token       TEXT NOT NULL UNIQUE,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "ipAddress" TEXT,
  "userAgent" TEXT,
  "userId"    TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE
);
CREATE INDEX session_user_id_idx ON session ("userId");

CREATE TABLE account (
  id                      TEXT PRIMARY KEY,
  "accountId"             TEXT NOT NULL,
  "providerId"            TEXT NOT NULL,
  "userId"                TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  "accessToken"           TEXT,
  "refreshToken"          TEXT,
  "idToken"               TEXT,
  "accessTokenExpiresAt"  TIMESTAMPTZ,
  "refreshTokenExpiresAt" TIMESTAMPTZ,
  scope                   TEXT,
  password                TEXT,
  "createdAt"             TIMESTAMPTZ NOT NULL DEFAULT now(),
  "updatedAt"             TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX account_user_id_idx ON account ("userId");

CREATE TABLE verification (
  id          TEXT PRIMARY KEY,
  identifier  TEXT NOT NULL,
  value       TEXT NOT NULL,
  "expiresAt" TIMESTAMPTZ NOT NULL,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------
-- Master produk (SKU TikTok Shop)
-- ---------------------------------------------------------------
CREATE TABLE products (
  sku_id       TEXT PRIMARY KEY,
  seller_sku   TEXT,
  product_name TEXT NOT NULL,
  variation    TEXT,
  category     TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TRIGGER products_set_updated_at BEFORE UPDATE ON products
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ---------------------------------------------------------------
-- Pesanan (level pesanan). Order Amount, ongkir, dan refund adalah nilai
-- per pesanan, jadi jumlahkan dari tabel ini, bukan dari order_items.
-- ---------------------------------------------------------------
CREATE TABLE orders (
  order_id                    TEXT PRIMARY KEY,
  status                      TEXT NOT NULL,            -- Selesai, Dikirim, Dibatalkan, Perlu dikirim
  substatus                   TEXT,
  cancel_return_type          TEXT,                     -- Cancel | Return/Refund
  order_type                  TEXT NOT NULL DEFAULT 'normal'
                              CHECK (order_type IN ('normal', 'preorder')),
  purchase_channel            TEXT,
  order_channel               TEXT,                     -- Product cards, Videos, LIVE
  payment_method              TEXT,
  fulfillment_type            TEXT,
  shipping_provider           TEXT,
  delivery_option             TEXT,
  province                    TEXT,
  city                        TEXT,
  order_amount                BIGINT NOT NULL,
  shipping_fee_after_discount BIGINT NOT NULL DEFAULT 0,
  original_shipping_fee       BIGINT NOT NULL DEFAULT 0,
  order_refund_amount         BIGINT NOT NULL DEFAULT 0,
  created_at                  TIMESTAMPTZ NOT NULL,
  paid_at                     TIMESTAMPTZ,
  shipped_at                  TIMESTAMPTZ,
  delivered_at                TIMESTAMPTZ,
  cancelled_at                TIMESTAMPTZ,
  cancel_by                   TEXT,
  cancel_reason               TEXT,
  last_import_job_id          UUID,
  imported_at                 TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at                  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX orders_created_at_idx ON orders (created_at);
CREATE INDEX orders_status_idx ON orders (status);
CREATE INDEX orders_paid_at_idx ON orders (paid_at);
CREATE TRIGGER orders_set_updated_at BEFORE UPDATE ON orders
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ---------------------------------------------------------------
-- Rincian item per pesanan (1 baris = 1 SKU dalam 1 pesanan)
-- ---------------------------------------------------------------
CREATE TABLE order_items (
  id                    BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id              TEXT NOT NULL REFERENCES orders(order_id) ON DELETE CASCADE,
  sku_id                TEXT NOT NULL REFERENCES products(sku_id),
  quantity              INTEGER NOT NULL CHECK (quantity > 0),
  return_quantity       INTEGER NOT NULL DEFAULT 0 CHECK (return_quantity >= 0),
  unit_price            BIGINT NOT NULL,
  subtotal_before_disc  BIGINT NOT NULL,
  platform_discount     BIGINT NOT NULL DEFAULT 0,
  seller_discount       BIGINT NOT NULL DEFAULT 0,
  subtotal_after_disc   BIGINT NOT NULL,
  CONSTRAINT order_items_order_sku_uq UNIQUE (order_id, sku_id),
  CONSTRAINT order_items_return_lte_qty CHECK (return_quantity <= quantity)
);
CREATE INDEX order_items_sku_id_idx ON order_items (sku_id);

-- ---------------------------------------------------------------
-- Penyelesaian pembayaran (ekspor Pendapatan > Detail pesanan)
-- order_id tanpa FK: laporan pendapatan bisa masuk sebelum pesanan diimpor.
-- ---------------------------------------------------------------
CREATE TABLE order_settlements (
  id                               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  reference_id                     TEXT NOT NULL,       -- ID Pesanan/Penyesuaian
  transaction_type                 TEXT NOT NULL,       -- Pesanan, dst.
  order_date                       DATE,
  payment_date                     DATE,
  currency                         TEXT NOT NULL DEFAULT 'IDR',
  settlement_amount                BIGINT NOT NULL DEFAULT 0,
  total_revenue                    BIGINT NOT NULL DEFAULT 0,
  subtotal_after_seller_discount   BIGINT NOT NULL DEFAULT 0,
  subtotal_before_discount         BIGINT NOT NULL DEFAULT 0,
  seller_discount                  BIGINT NOT NULL DEFAULT 0,
  horizon_distance_product_fee     BIGINT NOT NULL DEFAULT 0,
  refund_after_discount            BIGINT NOT NULL DEFAULT 0,
  refund_before_discount           BIGINT NOT NULL DEFAULT 0,
  refund_seller_discount           BIGINT NOT NULL DEFAULT 0,
  total_fees                       BIGINT NOT NULL DEFAULT 0,
  platform_commission_fee          BIGINT NOT NULL DEFAULT 0,
  preorder_service_fee             BIGINT NOT NULL DEFAULT 0,
  mall_service_fee                 BIGINT NOT NULL DEFAULT 0,
  payment_fee                      BIGINT NOT NULL DEFAULT 0,
  installment_handling_fee         BIGINT NOT NULL DEFAULT 0,
  shipping_fee                     BIGINT NOT NULL DEFAULT 0,
  logistics_advanced_shipping_fee  BIGINT NOT NULL DEFAULT 0,
  replacement_shipping_buyer       BIGINT NOT NULL DEFAULT 0,
  exchange_shipping_buyer          BIGINT NOT NULL DEFAULT 0,
  last_import_job_id               UUID,
  imported_at                      TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT order_settlements_ref_type_uq UNIQUE (reference_id, transaction_type)
);
CREATE INDEX order_settlements_payment_date_idx ON order_settlements (payment_date);

-- ---------------------------------------------------------------
-- Riwayat impor CSV (diproses worker RabbitMQ)
-- ---------------------------------------------------------------
CREATE TABLE import_jobs (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_type       TEXT NOT NULL CHECK (source_type IN ('orders', 'income')),
  original_filename TEXT NOT NULL,
  stored_path       TEXT NOT NULL,
  status            TEXT NOT NULL DEFAULT 'queued'
                    CHECK (status IN ('queued', 'processing', 'completed', 'completed_with_errors', 'failed')),
  total_rows        INTEGER NOT NULL DEFAULT 0,
  inserted_rows     INTEGER NOT NULL DEFAULT 0,
  updated_rows      INTEGER NOT NULL DEFAULT 0,
  failed_rows       INTEGER NOT NULL DEFAULT 0,
  error_message     TEXT,
  uploaded_by       TEXT REFERENCES "user"(id) ON DELETE SET NULL,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  started_at        TIMESTAMPTZ,
  finished_at       TIMESTAMPTZ
);
CREATE INDEX import_jobs_created_at_idx ON import_jobs (created_at DESC);

ALTER TABLE orders ADD CONSTRAINT orders_last_import_job_fk
  FOREIGN KEY (last_import_job_id) REFERENCES import_jobs(id) ON DELETE SET NULL;
ALTER TABLE order_settlements ADD CONSTRAINT order_settlements_last_import_job_fk
  FOREIGN KEY (last_import_job_id) REFERENCES import_jobs(id) ON DELETE SET NULL;

-- Baris yang ditolak validasi (tanpa data pribadi pembeli)
CREATE TABLE import_row_errors (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  import_job_id UUID NOT NULL REFERENCES import_jobs(id) ON DELETE CASCADE,
  row_number    INTEGER NOT NULL,
  reference_id  TEXT,                                  -- Order ID jika terbaca
  errors        JSONB NOT NULL,                        -- [{ "field": "...", "message": "..." }]
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX import_row_errors_job_idx ON import_row_errors (import_job_id);

-- ---------------------------------------------------------------
-- Audit trail aktivitas pengguna
-- ---------------------------------------------------------------
CREATE TABLE audit_logs (
  id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id    TEXT REFERENCES "user"(id) ON DELETE SET NULL,
  action     TEXT NOT NULL,                            -- login, import_csv, export_pdf, ...
  entity     TEXT,
  entity_id  TEXT,
  status     TEXT NOT NULL DEFAULT 'success' CHECK (status IN ('success', 'failed')),
  metadata   JSONB,
  ip_address TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX audit_logs_created_at_idx ON audit_logs (created_at DESC);
CREATE INDEX audit_logs_user_id_idx ON audit_logs (user_id);
