import { ROLES } from "../constants.js";
import { getDataQuality } from "../controller/data-quality.controller.js";
import { docs } from "../lib/docs/meta.js";
import { createRouter } from "../lib/docs/tracker.js";
import { requireAuth, requireRole } from "../middlewares/auth.middleware.js";
import { validate } from "../middlewares/validate.middleware.js";
import { dataQualityQuery, dataQualityResponse } from "../validations/import.validation.js";

const router = createRouter();

router.use(requireAuth, requireRole(ROLES.SUPERADMIN));

router.get(
  "/",
  docs({
    summary: "Kualitas data",
    description:
      "Metrik kelengkapan, validitas, duplikat, konsistensi skema, dan cakupan sumber dari riwayat impor, " +
      "daftar masalah beserta rekomendasi, dan profil kualitas file terakhir (port cek_kualitas.py).",
    tags: ["Data Management"],
    responses: { 200: { description: "Ringkasan kualitas data", schema: dataQualityResponse } },
  }),
  validate({ query: dataQualityQuery }),
  getDataQuality,
);

export default router;
