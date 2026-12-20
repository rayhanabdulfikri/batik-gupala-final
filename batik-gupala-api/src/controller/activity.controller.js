import { buildPaginationMeta, sendSuccess } from "../lib/response.js";
import * as activityRepository from "../repositories/activity.repository.js";

const toAktivitas = (r) => ({
  id: Number(r.id),
  waktu: r.waktu,
  judul: r.judul,
  detail: r.detail,
  level: r.level,
  pengguna: r.id_pengguna
    ? {
        id: r.id_pengguna,
        nama: r.nama_pengguna ?? null,
        email: r.email_pengguna ?? null,
        peran: r.peran_pengguna ?? null,
      }
    : null,
});

export async function listActivity(req, res) {
  const { page, limit, q, level, idPengguna, from, to } = req.validated.query;
  const { rows, total } = await activityRepository.findAll({
    q,
    level,
    idPengguna,
    from,
    to,
    limit,
    offset: (page - 1) * limit,
  });
  sendSuccess(res, rows.map(toAktivitas), {
    meta: buildPaginationMeta({ page, limit, total }),
  });
}

export async function listActivityActors(_req, res) {
  const rows = await activityRepository.findActors();
  sendSuccess(res, rows);
}
