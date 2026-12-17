import { CLEAR_DATA_CONFIRMATION, ROLES } from "../constants.js";
import { clearData } from "../controller/data.controller.js";
import { docs } from "../lib/docs/meta.js";
import { createRouter } from "../lib/docs/tracker.js";
import { requireAuth, requireRole } from "../middlewares/auth.middleware.js";
import { validate } from "../middlewares/validate.middleware.js";
import { clearDataBody, clearDataResponse } from "../validations/import.validation.js";

const router = createRouter();

router.use(requireAuth, requireRole(ROLES.SUPERADMIN));

router.delete(
  "/",
  docs({
    summary: "Kosongkan data bisnis",
    description:
      "Menghapus seluruh data hasil impor, katalog produk, pengeluaran, kampanye, dan riwayat impor. " +
      "Akun, pengaturan toko, laporan tersimpan, dan insight tetap ada. Tidak bisa dibatalkan. " +
      `Body wajib berisi { "konfirmasi": "${CLEAR_DATA_CONFIRMATION}" }.`,
    tags: ["Data Management"],
    responses: { 200: { description: "Data dikosongkan", schema: clearDataResponse } },
  }),
  validate({ body: clearDataBody }),
  clearData,
);

export default router;
