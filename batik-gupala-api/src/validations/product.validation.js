import { z } from "zod";
import { paginationMeta, successResponse } from "../lib/response.js";
import { normalizeSellerSku } from "../lib/importers/sku.js";

// Kode kategori sama dengan aturan client: 2–8 huruf kapital/angka (KMJ, HEM, KAIN, TAS, ...).
const kodeKategori = z
  .string()
  .trim()
  .transform((v) => v.toUpperCase())
  .pipe(z.string().regex(/^[A-Z0-9]{2,8}$/, "Kode kategori 2–8 huruf/angka, contoh: TAS"));

const rupiah = (label) =>
  z.number({ error: `${label} harus berupa angka` }).finite().max(1e12, `${label} terlalu besar`);

const rentang = (label) => z.coerce.number().min(0).optional().describe(label);

const boolQuery = z
  .enum(["true", "false"])
  .transform((v) => v === "true");

// ---------- request ----------
export const PRODUCT_SORTS = ["terjual", "sellerSku", "hargaJual", "hpp", "margin"];

export const listProductsQuery = z
  .object({
    page: z.coerce.number().int().min(1).default(1).describe("Nomor halaman"),
    limit: z.coerce.number().int().min(1).max(500).default(50)
      .describe("Jumlah data per halaman (maks. 500, cukup untuk memuat seluruh katalog sekaligus)"),
    q: z.string().trim().min(1).max(100).optional().describe("Cari sebagian SKU Seller"),
    kategori: z
      .string()
      .trim()
      .min(1)
      .transform((v) => [...new Set(v.split(",").map((k) => k.trim().toUpperCase()).filter(Boolean))])
      .optional()
      .describe("Filter kode kategori, pisahkan dengan koma (mis. KMJ,HEM)"),
    statusHpp: z.enum(["terisi", "kosong"]).optional().describe("terisi = HPP > 0, kosong = HPP belum diisi"),
    aktif: boolQuery.optional().describe("Filter produk aktif (true) atau nonaktif (false)"),
    hargaMin: rentang("Harga jual minimal (Rp)"),
    hargaMax: rentang("Harga jual maksimal (Rp)"),
    hppMin: rentang("HPP minimal (Rp)"),
    hppMax: rentang("HPP maksimal (Rp)"),
    urut: z.enum(PRODUCT_SORTS).default("terjual").describe("Kolom pengurutan"),
    arah: z.enum(["asc", "desc"]).optional()
      .describe("Arah pengurutan. Default: desc untuk terjual/hargaJual/hpp/margin, asc untuk sellerSku"),
  })
  .refine((q) => q.hargaMin === undefined || q.hargaMax === undefined || q.hargaMin <= q.hargaMax, {
    message: "hargaMin tidak boleh lebih besar dari hargaMax",
    path: ["hargaMin"],
  })
  .refine((q) => q.hppMin === undefined || q.hppMax === undefined || q.hppMin <= q.hppMax, {
    message: "hppMin tidak boleh lebih besar dari hppMax",
    path: ["hppMin"],
  });

export const sellerSkuParams = z.object({
  sellerSku: z
    .string()
    .transform(normalizeSellerSku)
    .pipe(z.string().min(1, "SKU Seller wajib diisi").max(200))
    .describe("SKU Seller (encode dengan encodeURIComponent bila berisi spasi atau garis miring)"),
});

export const updateProductBody = z
  .object({
    sellerSku: z
      .string()
      .transform(normalizeSellerSku)
      .pipe(z.string().min(1, "SKU Seller wajib diisi").max(200))
      .optional()
      .describe("SKU Seller baru. SKU ID dan pesanan yang terhubung ikut pindah ke SKU baru"),
    kodeKategori: kodeKategori.optional().describe("Kode kategori yang sudah terdaftar"),
    hargaJual: rupiah("Harga jual").gt(0, "Harga jual harus lebih dari 0").optional()
      .describe("Harga jual katalog (Rp). Dipakai bila produk belum punya transaksi"),
    hpp: rupiah("HPP").min(0, "HPP tidak boleh negatif").optional().describe("HPP per produk (Rp). 0 = belum diisi"),
    aktif: z.boolean().optional().describe("Aktif / nonaktifkan produk"),
  })
  .strict()
  .refine((b) => Object.keys(b).length > 0, { message: "Minimal satu kolom harus diisi" });

export const createCategoryBody = z
  .object({
    kode: kodeKategori.describe("Kode kategori, dipakai di depan SKU Seller (mis. TAS-...)"),
    label: z.string().trim().min(1, "Nama kategori wajib diisi").max(50).describe("Nama kategori"),
  })
  .strict();

export const categoryParams = z.object({
  kode: kodeKategori.describe("Kode kategori (2–8 huruf/angka), mis. TAS"),
});

// ---------- response (dokumentasi) ----------
const produk = z.object({
  sellerSku: z.string(),
  idSku: z.array(z.string()).describe("SKU ID dari platform (read-only). Daftar produk: satu SKU ID per baris; detail: seluruh SKU ID Seller SKU tersebut"),
  kodeKategori: z.string(),
  kategori: z.string().describe("Nama kategori"),
  motif: z.string().nullable(),
  hargaJual: z.number().describe("Harga dari transaksi terbaru; bila belum ada transaksi, harga katalog"),
  sumberHarga: z.enum(["transaksi", "katalog"]),
  hargaJualKatalog: z.number(),
  hpp: z.number().describe("0 = belum diisi"),
  hppDummy: z.boolean(),
  margin: z.number().nullable().describe("(hargaJual − hpp) / hargaJual; null bila HPP atau harga belum ada"),
  terjual: z.number().int().describe("Jumlah barang dikurangi retur, tanpa pesanan batal/retur"),
  aktif: z.boolean(),
  diperbaruiPada: z.string(),
});

export const productListResponse = successResponse({ data: z.array(produk), meta: paginationMeta });
export const productResponse = successResponse({ data: produk });

export const productDetailResponse = successResponse({
  data: produk.extend({
    variasi: z.array(
      z.object({
        idSku: z.string(),
        variasi: z.string().nullable(),
        terjual: z.number().int(),
      }),
    ),
  }),
});

export const productSummaryResponse = successResponse({
  data: z.object({
    totalProduk: z.number().int(),
    produkAktif: z.number().int(),
    hppTerisi: z.number().int(),
    rataRataMargin: z.number().nullable().describe("Rata-rata margin kotor produk ber-HPP; null bila belum ada"),
  }),
});

export const deleteProductResponse = successResponse({ data: z.object({ sellerSku: z.string() }) });

const kategori = z.object({
  kode: z.string(),
  label: z.string(),
  jumlahProduk: z.number().int(),
});

export const categoryListResponse = successResponse({ data: z.array(kategori) });
export const categoryResponse = successResponse({ data: kategori });
export const deleteCategoryResponse = successResponse({ data: z.object({ kode: z.string() }) });
