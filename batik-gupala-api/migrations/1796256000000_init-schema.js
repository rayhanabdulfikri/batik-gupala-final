import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// Migrasi awal memakai db/schema.sql sebagai satu-satunya sumber.
// Perubahan skema berikutnya: buat migrasi baru (npm run migrate:create <nama>),
// jangan edit file ini setelah dijalankan di staging.
const schemaPath = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../db/schema.sql",
);

export const up = (pgm) => {
  pgm.sql(readFileSync(schemaPath, "utf8"));
};

export const down = (pgm) => {
  pgm.sql(`
    DROP TABLE IF EXISTS audit_logs, import_row_errors, import_jobs, order_settlements,
      order_items, orders, products, verification, account, session, "user" CASCADE;
    DROP FUNCTION IF EXISTS set_updated_at();
  `);
};
