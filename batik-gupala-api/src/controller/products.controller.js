import { pool } from "../config/db.js";
import { PRODUCT_TYPES } from "../constants.js";
import { HttpError } from "../lib/http-error.js";
import { parseSellerSku } from "../lib/importers/sku.js";
import { buildPaginationMeta, sendSuccess } from "../lib/response.js";
import * as activityRepository from "../repositories/activity.repository.js";
import * as productsRepository from "../repositories/products.repository.js";

const toProduk = (r) => ({
  sellerSku: r.seller_sku,
  // Daftar: satu baris = satu SKU ID. Detail/ubah produk: seluruh SKU ID milik Seller SKU.
  idSku: r.sku_ids ?? (r.id_sku ? [r.id_sku] : []),
  kodeKategori: r.kode_kategori,
  kategori: r.kategori,
  motif: r.motif,
  hargaJual: r.harga_jual,
  sumberHarga: r.dari_transaksi ? "transaksi" : "katalog",
  hargaJualKatalog: r.harga_jual_katalog,
  hpp: r.hpp,
  hppDummy: r.hpp_dummy,
  margin: r.margin,
  terjual: r.terjual,
  aktif: r.aktif,
  diperbaruiPada: r.diperbarui_pada,
});

const toKategori = (r) => ({ kode: r.kode, label: r.label, jumlahProduk: r.jumlah_produk ?? 0 });

const notFound = () => new HttpError(404, "NOT_FOUND", "Produk tidak ditemukan");

async function inTransaction(work) {
  const db = await pool.connect();
  try {
    await db.query("BEGIN");
    const result = await work(db);
    await db.query("COMMIT");
    return result;
  } catch (err) {
    await db.query("ROLLBACK");
    throw err;
  } finally {
    db.release();
  }
}

export async function listProducts(req, res) {
  const { page, limit, ...filters } = req.validated.query;
  const { rows, total } = await productsRepository.findAll({
    ...filters,
    limit,
    offset: (page - 1) * limit,
  });
  sendSuccess(res, rows.map(toProduk), { meta: buildPaginationMeta({ page, limit, total }) });
}

const toSkuMap = (r) => ({
  idSku: r.id_sku,
  sellerSku: r.seller_sku,
  idProduk: r.id_produk,
  namaProduk: r.nama_produk,
  variasi: r.variasi,
});

export async function getSkuProductMap(_req, res) {
  const rows = await productsRepository.findSkuProductMap();
  sendSuccess(res, rows.map(toSkuMap));
}

export async function getProductSummary(_req, res) {
  const r = await productsRepository.summary();
  sendSuccess(res, {
    totalProduk: r.total_produk,
    produkAktif: r.produk_aktif,
    hppTerisi: r.hpp_terisi,
    rataRataMargin: r.rata_rata_margin,
  });
}

export async function getProduct(req, res) {
  const { sellerSku } = req.validated.params;
  const produk = await productsRepository.findOne(sellerSku);
  if (!produk) throw notFound();
  const variasi = await productsRepository.findVariants(sellerSku);
  sendSuccess(res, {
    ...toProduk(produk),
    variasi: variasi.map((v) => ({ idSku: v.id_sku, variasi: v.variasi, terjual: v.terjual })),
  });
}

export async function updateProduct(req, res) {
  const { sellerSku } = req.validated.params;
  const body = req.validated.body;

  const hasil = await inTransaction(async (db) => {
    const lama = await productsRepository.lockCatalogRow(db, sellerSku);
    if (!lama) throw notFound();

    const changes = { hargaJual: body.hargaJual, hpp: body.hpp, aktif: body.aktif };
    const skuBaru = body.sellerSku && body.sellerSku !== lama.seller_sku ? body.sellerSku : null;
    if (skuBaru) {
      if (await productsRepository.exists(db, skuBaru)) {
        throw new HttpError(409, "PRODUCT_EXISTS", "SKU Seller sudah dipakai produk lain", [
          { field: "sellerSku", message: "SKU Seller sudah dipakai produk lain" },
        ]);
      }
      changes.sellerSku = skuBaru;
      // Sama dengan client: motif dibaca ulang dari SKU Seller baru.
      changes.motif = parseSellerSku(skuBaru).motif;
    }

    if (body.kodeKategori) {
      if (!(await productsRepository.categoryExists(db, body.kodeKategori))) {
        throw new HttpError(422, "CATEGORY_NOT_FOUND", "Kategori belum terdaftar", [
          { field: "kodeKategori", message: `Kategori ${body.kodeKategori} belum terdaftar` },
        ]);
      }
      changes.kodeKategori = body.kodeKategori;
    } else if (skuBaru) {
      // Kategori tidak dikirim: ikuti kode di depan SKU Seller baru bila kategorinya terdaftar.
      const { kodeKategori } = parseSellerSku(skuBaru);
      if (await productsRepository.categoryExists(db, kodeKategori)) changes.kodeKategori = kodeKategori;
    }

    await productsRepository.update(db, lama.seller_sku, changes);
    const skuAkhir = changes.sellerSku ?? lama.seller_sku;
    await activityRepository.log(db, {
      judul: "Produk diperbarui",
      detail: skuBaru ? `${lama.seller_sku} → ${skuBaru}` : skuAkhir,
      idPengguna: req.user.id,
    });
    return productsRepository.findOne(skuAkhir, db);
  });

  sendSuccess(res, toProduk(hasil));
}

export async function deleteProduct(req, res) {
  const { sellerSku } = req.validated.params;
  await inTransaction(async (db) => {
    if (!(await productsRepository.remove(db, sellerSku))) throw notFound();
    await activityRepository.log(db, {
      judul: "Produk dihapus",
      detail: sellerSku,
      level: "peringatan",
      idPengguna: req.user.id,
    });
  });
  sendSuccess(res, { sellerSku });
}

export async function listCategories(_req, res) {
  const rows = await productsRepository.findCategories();
  sendSuccess(res, rows.map(toKategori));
}

export async function createCategory(req, res) {
  const { kode, label } = req.validated.body;
  const kategori = await inTransaction(async (db) => {
    const baru = await productsRepository.createCategory(db, { kode, label });
    if (!baru) {
      throw new HttpError(409, "CATEGORY_EXISTS", "Kode kategori sudah dipakai", [
        { field: "kode", message: "Kode kategori sudah dipakai" },
      ]);
    }
    await activityRepository.log(db, {
      judul: "Kategori produk ditambahkan",
      detail: `${baru.kode} · ${baru.label}`,
      idPengguna: req.user.id,
    });
    return baru;
  });
  sendSuccess(res, toKategori(kategori), { statusCode: 201 });
}

export async function deleteCategory(req, res) {
  const { kode } = req.validated.params;
  if (Object.hasOwn(PRODUCT_TYPES, kode)) {
    throw new HttpError(409, "CATEGORY_BUILTIN", "Kategori bawaan tidak dapat dihapus", [
      { field: "kode", message: `Kategori bawaan ${kode} dipakai laporan keuangan` },
    ]);
  }
  await inTransaction(async (db) => {
    if (!(await productsRepository.categoryExists(db, kode))) {
      throw new HttpError(404, "CATEGORY_NOT_FOUND", "Kategori tidak ditemukan", [
        { field: "kode", message: `Kategori ${kode} tidak ditemukan` },
      ]);
    }
    const jumlahProduk = await productsRepository.countCategoryProducts(db, kode);
    if (jumlahProduk > 0) {
      throw new HttpError(
        409,
        "CATEGORY_IN_USE",
        `Kategori masih dipakai ${jumlahProduk} produk`,
        [{ field: "kode", message: "Pindahkan produk ke kategori lain sebelum menghapus" }],
      );
    }
    await productsRepository.removeCategory(db, kode);
    await activityRepository.log(db, {
      judul: "Kategori produk dihapus",
      detail: kode,
      level: "peringatan",
      idPengguna: req.user.id,
    });
  });
  sendSuccess(res, { kode });
}
