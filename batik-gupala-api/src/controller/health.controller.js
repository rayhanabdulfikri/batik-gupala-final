import { pool } from "../config/db.js";
import { sendSuccess } from "../lib/response.js";

export async function check(_req, res) {
  await pool.query("SELECT 1");
  sendSuccess(res, { database: "ok", time: new Date().toISOString() });
}
