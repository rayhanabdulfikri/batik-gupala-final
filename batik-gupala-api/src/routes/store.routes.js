import { getStore } from "../controller/store.controller.js";
import { docs } from "../lib/docs/meta.js";
import { createRouter } from "../lib/docs/tracker.js";
import { requireAuth } from "../middlewares/auth.middleware.js";

const router = createRouter();

// Semua peran yang login boleh membaca data dashboard.
router.use(requireAuth);

router.get(
  "/",
  docs({
    summary: "Snapshot data dashboard",
    description:
      "Seluruh data bisnis dari PostgreSQL dalam bentuk state client (pesanan, pendapatan, status " +
      "pembayaran, produk, Product List, invoice iklan, pengeluaran, kampanye, riwayat impor, aktivitas) " +
      "untuk menghidrasi dashboard setelah halaman dimuat ulang.",
    tags: ["Store"],
    responses: { 200: { description: "Snapshot data dashboard" } },
  }),
  getStore,
);

export default router;
