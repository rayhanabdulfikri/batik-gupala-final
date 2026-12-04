import { pool } from "../config/db.js";

export async function check(_req, res) {
  await pool.query("SELECT 1");
  res.json({ status: "ok", time: new Date().toISOString() });
}
