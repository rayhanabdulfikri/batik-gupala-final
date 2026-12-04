import pg from "pg";
import { env } from "./env.js";

// BIGINT (int8) dan NUMERIC (hasil SUM) default-nya dikembalikan sebagai string.
// Nominal rupiah masih jauh di bawah 2^53, jadi aman diubah ke Number.
// ID pesanan/SKU disimpan TEXT, jadi tidak terpengaruh.
pg.types.setTypeParser(20, (v) => Number(v));
pg.types.setTypeParser(1700, (v) => Number(v));

export const pool = new pg.Pool({ connectionString: env.DATABASE_URL });
