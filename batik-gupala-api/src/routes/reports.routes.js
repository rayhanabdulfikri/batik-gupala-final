import { getFinancialReport } from "../controller/reports.controller.js";
import { docs } from "../lib/docs/meta.js";
import { createRouter } from "../lib/docs/tracker.js";
import { requireAuth } from "../middlewares/auth.middleware.js";
import { validate } from "../middlewares/validate.middleware.js";
import { financialReportQuery, financialReportResponse } from "../validations/report.validation.js";

const router = createRouter();

// Laporan hanya menampilkan data, jadi semua peran yang login boleh melihat.
router.use(requireAuth);

router.get(
  "/financial",
  docs({
    summary: "Laporan keuangan",
    description:
      "Angka halaman Laporan (siap cetak) untuk satu periode tanggal pesanan: jumlah Order ID per status, " +
      "penjualan (subtotal, diskon penjual, dibatalkan, return/refund, omzet), 41 komponen biaya potongan " +
      "platform, revenue, HPP per kategori, laba kotor, biaya marketing (invoice iklan), laba bersih, serta " +
      "rekonsiliasi piutang dan pencairan dana. Rincian biaya diambil per pesanan dari Status Pembayaran " +
      "terbaru lalu Detail pesanan; bila keduanya tidak ada, sheet Laporan file Pendapatan diskalakan ke " +
      "periode. Tanpa periode, dipakai rentang seluruh pesanan.",
    tags: ["Reports"],
    responses: { 200: { description: "Angka laporan keuangan", schema: financialReportResponse } },
  }),
  validate({ query: financialReportQuery }),
  getFinancialReport,
);

export default router;
