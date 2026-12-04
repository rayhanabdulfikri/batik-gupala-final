import { pool } from "../config/db.js";

// Semua query memakai parameter ($1, $2, ...), tidak pernah menyambung string input.
export async function findAll({ status, dateFrom, dateTo, limit, offset }) {
  const where = [];
  const params = [];

  if (status) {
    params.push(status);
    where.push(`status = $${params.length}`);
  }
  if (dateFrom) {
    params.push(dateFrom);
    where.push(`created_at >= ($${params.length}::date::timestamp AT TIME ZONE 'Asia/Jakarta')`);
  }
  if (dateTo) {
    params.push(dateTo);
    where.push(
      `created_at < (($${params.length}::date + 1)::timestamp AT TIME ZONE 'Asia/Jakarta')`,
    );
  }

  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";

  const [{ rows }, { rows: countRows }] = await Promise.all([
    pool.query(
      `SELECT order_id, status, substatus, order_type, order_channel, payment_method,
              order_amount, order_refund_amount, created_at, paid_at
         FROM orders ${whereSql}
        ORDER BY created_at DESC
        LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limit, offset],
    ),
    pool.query(`SELECT count(*)::int AS total FROM orders ${whereSql}`, params),
  ]);

  return { rows, total: countRows[0].total };
}
