import { ROLES } from "../constants.js";
import {
  deleteImport,
  getImport,
  getImportSummary,
  listImports,
  uploadImports,
} from "../controller/imports.controller.js";
import { docs } from "../lib/docs/meta.js";
import { createRouter } from "../lib/docs/tracker.js";
import { requireAuth, requireRole } from "../middlewares/auth.middleware.js";
import { uploadImportFiles } from "../middlewares/upload.middleware.js";
import { validate } from "../middlewares/validate.middleware.js";
import {
  deleteImportResponse,
  importDetailQuery,
  importDetailResponse,
  importIdParams,
  importListResponse,
  importSummaryResponse,
  listImportsQuery,
  uploadRequestBody,
  uploadResponse,
} from "../validations/import.validation.js";

const router = createRouter();

// Melihat riwayat dan ringkasan boleh untuk semua peran; unggah dan hapus untuk superadmin & executive.
router.use(requireAuth);
const bolehKelolaImpor = requireRole(ROLES.SUPERADMIN, ROLES.EXECUTIVE);

router.post(
  "/",
  docs({
    summary: "Unggah file impor",
    description:
      "Unggah satu atau beberapa file ekspor TikTok Shop (Semua pesanan, Pendapatan, Status pembayaran, " +
      "Product List, invoice Biaya Iklan). Jenis file dikenali otomatis dari sheet dan kolomnya. " +
      "Setiap file diproses langsung di request ini dan disimpan dalam satu transaksi. File gagal tetap " +
      "dicatat di riwayat dengan status Gagal. Data pribadi pembeli tidak dibaca.",
    tags: ["Data Management"],
    requestBody: uploadRequestBody,
    responses: { 201: { description: "Hasil impor per file", schema: uploadResponse } },
  }),
  bolehKelolaImpor,
  uploadImportFiles,
  uploadImports,
);

router.get(
  "/",
  docs({
    summary: "Riwayat impor",
    description: "Daftar batch impor, terbaru lebih dulu.",
    tags: ["Data Management"],
    responses: { 200: { description: "Riwayat impor terpaginasi", schema: importListResponse } },
  }),
  validate({ query: listImportsQuery }),
  listImports,
);

router.get(
  "/ringkasan",
  docs({
    summary: "Ringkasan impor",
    description: "Kartu ringkasan halaman Impor Data: total batch, baris diproses, impor gagal, dan baris tersimpan per sumber.",
    tags: ["Data Management"],
    responses: { 200: { description: "Ringkasan impor", schema: importSummaryResponse } },
  }),
  getImportSummary,
);

router.get(
  "/:id",
  docs({
    summary: "Detail batch impor",
    description: "Detail satu batch, termasuk baris yang ditolak beserta alasannya dan profil kualitas file.",
    tags: ["Data Management"],
    responses: {
      200: { description: "Detail batch", schema: importDetailResponse },
      404: { description: "Riwayat impor tidak ditemukan" },
    },
  }),
  validate({ params: importIdParams, query: importDetailQuery }),
  getImport,
);

router.delete(
  "/:id",
  docs({
    summary: "Hapus riwayat impor",
    description: "Menghapus catatan riwayat saja. Data yang sudah tersimpan dari file tersebut tidak ikut terhapus.",
    tags: ["Data Management"],
    responses: {
      200: { description: "Riwayat dihapus", schema: deleteImportResponse },
      404: { description: "Riwayat impor tidak ditemukan" },
    },
  }),
  bolehKelolaImpor,
  validate({ params: importIdParams }),
  deleteImport,
);

export default router;
