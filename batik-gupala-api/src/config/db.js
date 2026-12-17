import pg from "pg";
import { env } from "./env.js";

// BIGINT (int8) dan NUMERIC (hasil SUM) default-nya dikembalikan sebagai string.
// Nominal rupiah masih jauh di bawah 2^53, jadi aman diubah ke Number.
// ID pesanan/SKU disimpan TEXT, jadi tidak terpengaruh.
pg.types.setTypeParser(20, (v) => Number(v));
pg.types.setTypeParser(1700, (v) => Number(v));

// Kolom timestamp (tanpa zona) berisi waktu WIB dari file TikTok (lihat db/schema.sql).
// Default-nya dibaca sebagai waktu lokal server, sehingga bergeser kalau server tidak di WIB.
// Kembalikan sebagai ISO 8601 dengan offset +07:00 supaya client membaca waktu yang benar.
pg.types.setTypeParser(1114, (v) => `${v.replace(" ", "T")}+07:00`);
// Kolom date dikembalikan apa adanya ("YYYY-MM-DD"), bukan Date tengah malam waktu lokal.
pg.types.setTypeParser(1082, (v) => v);

export const pool = new pg.Pool({ connectionString: env.DATABASE_URL });
