import {
  getAdInvoices,
  getReceivables,
  getWithdrawals,
} from "../controller/funds.controller.js";
import { docs } from "../lib/docs/meta.js";
import { createRouter } from "../lib/docs/tracker.js";
import { requireAuth } from "../middlewares/auth.middleware.js";
import { validate } from "../middlewares/validate.middleware.js";
import {
  adInvoicesQuery,
  adInvoicesResponse,
  fundsPeriodQuery,
  receivablesResponse,
  withdrawalsResponse,
} from "../validations/funds.validation.js";

const router = createRouter();

// Halaman Dana TikTok hanya menampilkan data, jadi semua peran yang login boleh melihat.
router.use(requireAuth);

router.get(
  "/receivables",
  docs({
    summary: "Piutang TikTok",
    description:
      "Tab Piutang: pesanan yang dananya belum cair, dicocokkan dengan snapshot Status Pembayaran terbaru " +
      "(nominal = estimasi penyelesaian). Pesanan Perlu Dikirim dan Sedang Transit selalu piutang; pesanan " +
      "Terkirim tetap piutang selama masih ada saldo di snapshot, atau belum cair di file Pendapatan dan belum " +
      "melewati estimasi. Baris snapshot tanpa pasangan di Semua pesanan ditandai Unmatched. Pesanan retur " +
      "dipisahkan ke daftar retur. Periode memfilter tanggal pesanan; tanpa periode = semua pesanan.",
    tags: ["Funds"],
    responses: { 200: { description: "KPI, grafik, dan daftar piutang", schema: receivablesResponse } },
  }),
  validate({ query: fundsPeriodQuery }),
  getReceivables,
);

router.get(
  "/withdrawals",
  docs({
    summary: "Penarikan & Settlement",
    description:
      "Tab Penarikan & Settlement dari sheet Riwayat penarikan file Pendapatan. Earnings = dana masuk saldo " +
      "TikTok, Withdrawal = penarikan ke rekening bank. Hanya transaksi berstatus berhasil dan punya waktu " +
      "keberhasilan yang masuk total realisasi. Periode memfilter tanggal berhasil (atau tanggal permintaan " +
      "untuk transaksi yang belum berhasil). Nomor rekening dikirim tersamar.",
    tags: ["Funds"],
    responses: { 200: { description: "KPI, seri harian, dan riwayat transaksi", schema: withdrawalsResponse } },
  }),
  validate({ query: fundsPeriodQuery }),
  getWithdrawals,
);

router.get(
  "/ad-invoices",
  docs({
    summary: "Biaya iklan",
    description:
      "Tab Biaya Iklan dari file invoice iklan TikTok Shop. Tanpa periode, dipakai rentang seluruh invoice. " +
      "Cakupan membandingkan rentang invoice dengan laporan Product List terbaru, karena ROAS hanya sah " +
      "dihitung pada periode yang sama.",
    tags: ["Funds"],
    responses: { 200: { description: "Cakupan, ringkasan, biaya harian, dan daftar invoice", schema: adInvoicesResponse } },
  }),
  validate({ query: adInvoicesQuery }),
  getAdInvoices,
);

export default router;
