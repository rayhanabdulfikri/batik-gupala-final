import { ROLES } from "../constants.js";
import {
  createCategory,
  deleteCategory,
  listCategories,
} from "../controller/products.controller.js";
import { docs } from "../lib/docs/meta.js";
import { createRouter } from "../lib/docs/tracker.js";
import { requireAuth, requireRole } from "../middlewares/auth.middleware.js";
import { validate } from "../middlewares/validate.middleware.js";
import {
  categoryListResponse,
  categoryParams,
  categoryResponse,
  createCategoryBody,
  deleteCategoryResponse,
} from "../validations/product.validation.js";

const router = createRouter();

router.use(requireAuth);

router.get(
  "/",
  docs({
    summary: "Kategori produk",
    description: "Daftar kategori (KMJ, HEM, KAIN, dan kategori tambahan penjual) beserta jumlah produknya.",
    tags: ["Products"],
    responses: { 200: { description: "Daftar kategori", schema: categoryListResponse } },
  }),
  listCategories,
);

router.post(
  "/",
  docs({
    summary: "Tambah kategori produk",
    description: "Kode 2–8 huruf/angka (otomatis huruf kapital), dipakai di depan SKU Seller, misalnya TAS-...",
    tags: ["Products"],
    responses: {
      201: { description: "Kategori dibuat", schema: categoryResponse },
      409: { description: "Kode kategori sudah dipakai" },
    },
  }),
  requireRole(ROLES.SUPERADMIN),
  validate({ body: createCategoryBody }),
  createCategory,
);

router.delete(
  "/:kode",
  docs({
    summary: "Hapus kategori produk",
    description:
      "Menghapus kategori tambahan. Kategori bawaan (KMJ/HEM/KAIN) dan kategori yang masih dipakai produk tidak dapat dihapus.",
    tags: ["Products"],
    responses: {
      200: { description: "Kategori dihapus", schema: deleteCategoryResponse },
      404: { description: "Kategori tidak ditemukan" },
      409: { description: "Kategori bawaan atau masih dipakai produk" },
    },
  }),
  requireRole(ROLES.SUPERADMIN),
  validate({ params: categoryParams }),
  deleteCategory,
);

export default router;
