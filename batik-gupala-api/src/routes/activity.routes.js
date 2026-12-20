import { ROLES } from "../constants.js";
import { listActivity, listActivityActors } from "../controller/activity.controller.js";
import { docs } from "../lib/docs/meta.js";
import { createRouter } from "../lib/docs/tracker.js";
import { requireAuth, requireRole } from "../middlewares/auth.middleware.js";
import { validate } from "../middlewares/validate.middleware.js";
import {
  activityActorsResponse,
  activityListResponse,
  listActivityQuery,
} from "../validations/activity.validation.js";

const router = createRouter();

// Riwayat aktivitas seluruh pengguna hanya untuk superadmin.
router.use(requireAuth, requireRole(ROLES.SUPERADMIN));

router.get(
  "/",
  docs({
    summary: "Log aktivitas pengguna",
    description:
      "Riwayat aktivitas seluruh pengguna (impor, perubahan produk, kategori, kosongkan data), terbaru lebih dulu, lengkap dengan pengguna pelakunya.",
    tags: ["Activity"],
    responses: { 200: { description: "Daftar aktivitas terpaginasi", schema: activityListResponse } },
  }),
  validate({ query: listActivityQuery }),
  listActivity,
);

router.get(
  "/pengguna",
  docs({
    summary: "Pengguna dengan aktivitas",
    description: "Daftar pengguna yang pernah memiliki log aktivitas, beserta jumlah log-nya (untuk filter).",
    tags: ["Activity"],
    responses: { 200: { description: "Daftar pengguna aktif", schema: activityActorsResponse } },
  }),
  listActivityActors,
);

export default router;
