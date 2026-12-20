import { ROLES } from "../constants.js";
import {
  deleteProduct,
  getProduct,
  getProductSummary,
  getSkuProductMap,
  listProducts,
  updateProduct,
} from "../controller/products.controller.js";
import { docs } from "../lib/docs/meta.js";
import { createRouter } from "../lib/docs/tracker.js";
import { requireAuth, requireRole } from "../middlewares/auth.middleware.js";
import { validate } from "../middlewares/validate.middleware.js";
import {
  deleteProductResponse,
  listProductsQuery,
  productDetailResponse,
  productListResponse,
  productResponse,
  productSummaryResponse,
  sellerSkuParams,
  updateProductBody,
} from "../validations/product.validation.js";

const router = createRouter();

// Melihat katalog boleh untuk semua peran; mengubah untuk superadmin & executive; menghapus hanya superadmin.
router.use(requireAuth);
const bolehUbahProduk = requireRole(ROLES.SUPERADMIN, ROLES.EXECUTIVE);
const hanyaSuperadmin = requireRole(ROLES.SUPERADMIN);

router.get(
  "/",
  docs({
    summary: "Katalog produk",
    description:
      "Produk per SKU Seller untuk halaman Produk. Harga jual diambil dari transaksi terbaru (harga satuan " +
      "dikurangi diskon penjual per unit); bila belum ada transaksi dipakai harga katalog. Terjual = jumlah " +
      "dikurangi retur, tanpa pesanan batal/retur. Margin = (harga jual − HPP) / harga jual.",
    tags: ["Products"],
    responses: { 200: { description: "Katalog produk terpaginasi", schema: productListResponse } },
  }),
  validate({ query: listProductsQuery }),
  listProducts,
);

router.get(
  "/ringkasan",
  docs({
    summary: "Ringkasan produk",
    description: "Kartu di halaman Produk: produk aktif, HPP terisi, dan rata-rata margin kotor.",
    tags: ["Products"],
    responses: { 200: { description: "Ringkasan katalog", schema: productSummaryResponse } },
  }),
  getProductSummary,
);

router.get(
  "/sku-map",
  docs({
    summary: "Peta SKU ID ke produk Product List",
    description:
      "Seluruh SKU ID beserta Seller SKU dan produk Product List (idProduk, namaProduk) hasil impor. " +
      "Dipakai dashboard untuk mengelompokkan ranking produk per nama produk asli; " +
      "idProduk null berarti SKU ID belum terhubung ke produk.",
    tags: ["Products"],
    responses: { 200: { description: "Daftar peta SKU ID -> produk" } },
  }),
  getSkuProductMap,
);

router.get(
  "/:sellerSku",
  docs({
    summary: "Detail produk",
    description: "Satu produk beserta SKU ID dan variasinya.",
    tags: ["Products"],
    responses: {
      200: { description: "Detail produk", schema: productDetailResponse },
      404: { description: "Produk tidak ditemukan" },
    },
  }),
  validate({ params: sellerSkuParams }),
  getProduct,
);

router.patch(
  "/:sellerSku",
  docs({
    summary: "Ubah produk",
    description:
      "Ubah SKU Seller, kategori, harga jual katalog, HPP, atau status aktif. Mengganti SKU Seller ikut " +
      "memindahkan SKU ID dan pesanannya; bila kategori tidak dikirim, kategori mengikuti kode di depan " +
      "SKU Seller baru. Mengisi HPP menghapus tanda HPP demo.",
    tags: ["Products"],
    responses: {
      200: { description: "Produk setelah diubah", schema: productResponse },
      404: { description: "Produk tidak ditemukan" },
      409: { description: "SKU Seller baru sudah dipakai produk lain" },
    },
  }),
  bolehUbahProduk,
  validate({ params: sellerSkuParams, body: updateProductBody }),
  updateProduct,
);

router.delete(
  "/:sellerSku",
  docs({
    summary: "Hapus produk",
    description:
      "Menghapus produk dari katalog. Riwayat pesanan tetap ada, tetapi SKU ID-nya tidak lagi terhubung ke " +
      "produk ini. Impor Semua pesanan berikutnya membuat ulang produk bila SKU Seller-nya masih muncul.",
    tags: ["Products"],
    responses: {
      200: { description: "Produk dihapus", schema: deleteProductResponse },
      404: { description: "Produk tidak ditemukan" },
    },
  }),
  hanyaSuperadmin,
  validate({ params: sellerSkuParams }),
  deleteProduct,
);

export default router;
