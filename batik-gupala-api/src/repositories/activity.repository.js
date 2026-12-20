// Log aktivitas + notifikasi untuk semua pengguna (kartu Aktivitas terbaru & lonceng notifikasi).
import { pool } from "../config/db.js";

export async function log(db, { judul, detail, level = "info", idPengguna = null }) {
  const {
    rows: [aktivitas],
  } = await db.query(
    `INSERT INTO aktivitas (judul, detail, level, id_pengguna) VALUES ($1, $2, $3, $4) RETURNING id`,
    [judul, detail, level, idPengguna],
  );
  await db.query(
    `INSERT INTO notifikasi (id_aktivitas, id_pengguna) SELECT $1, id FROM "user"`,
    [aktivitas.id],
  );
  return aktivitas.id;
}

// Filter daftar aktivitas. Dipakai bersama oleh query data dan count.
function buildWhere({ q, level, idPengguna, from, to }) {
  const clauses = [];
  const params = [];
  if (q) {
    params.push(`%${q.replace(/[\\%_]/g, "\\$&")}%`);
    const i = params.length;
    clauses.push(
      `(a.judul ILIKE $${i} OR a.detail ILIKE $${i} OR u.name ILIKE $${i} OR u.email ILIKE $${i})`,
    );
  }
  if (level) {
    params.push(level);
    clauses.push(`a.level = $${params.length}`);
  }
  if (idPengguna) {
    params.push(idPengguna);
    clauses.push(`a.id_pengguna = $${params.length}`);
  }
  if (from) {
    params.push(from);
    clauses.push(`a.waktu >= $${params.length}::date`);
  }
  if (to) {
    params.push(to);
    clauses.push(`a.waktu < ($${params.length}::date + interval '1 day')`);
  }
  return { sql: clauses.length ? `WHERE ${clauses.join(" AND ")}` : "", params };
}

export async function findAll({ q, level, idPengguna, from, to, limit, offset }) {
  const where = buildWhere({ q, level, idPengguna, from, to });
  const [{ rows }, { rows: count }] = await Promise.all([
    pool.query(
      `SELECT a.id, a.waktu, a.judul, a.detail, a.level, a.id_pengguna,
              u.name AS nama_pengguna, u.email AS email_pengguna, u.role AS peran_pengguna
         FROM aktivitas a
         LEFT JOIN "user" u ON u.id = a.id_pengguna
         ${where.sql}
        ORDER BY a.waktu DESC, a.id DESC
        LIMIT $${where.params.length + 1} OFFSET $${where.params.length + 2}`,
      [...where.params, limit, offset],
    ),
    pool.query(
      `SELECT count(*)::int AS total
         FROM aktivitas a
         LEFT JOIN "user" u ON u.id = a.id_pengguna
         ${where.sql}`,
      where.params,
    ),
  ]);
  return { rows, total: count[0].total };
}

// Pengguna yang pernah punya log, untuk filter "Pengguna" di halaman Log Aktivitas.
export async function findActors() {
  const { rows } = await pool.query(
    `SELECT u.id, u.name AS nama, u.email, u.role AS peran, count(a.id)::int AS jumlah
       FROM aktivitas a
       JOIN "user" u ON u.id = a.id_pengguna
      GROUP BY u.id, u.name, u.email, u.role
      ORDER BY jumlah DESC, u.name`,
  );
  return rows;
}
