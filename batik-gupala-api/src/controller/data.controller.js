import { pool } from "../config/db.js";
import { sendSuccess } from "../lib/response.js";
import * as activityRepository from "../repositories/activity.repository.js";
import { BUSINESS_TABLES, clearBusinessData } from "../repositories/data.repository.js";

export async function clearData(req, res) {
  const db = await pool.connect();
  try {
    await db.query("BEGIN");
    await clearBusinessData(db);
    await activityRepository.log(db, {
      judul: "Data dikosongkan",
      detail: "Seluruh data bisnis dan riwayat impor dihapus",
      level: "peringatan",
      idPengguna: req.user.id,
    });
    await db.query("COMMIT");
  } catch (err) {
    await db.query("ROLLBACK");
    throw err;
  } finally {
    db.release();
  }
  sendSuccess(res, { tabelDikosongkan: BUSINESS_TABLES });
}
