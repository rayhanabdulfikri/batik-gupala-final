// Parser ekspor "Semua pesanan" (sheet OrderSKUList).
// Validasi baris sama dengan client; pembersihan memakai port script cleaning data.
import { klasifikasikanStatusRetur } from "../cleaning/status.js";
import { hitungDistribusi, profilKualitas } from "../cleaning/kualitas.js";
import { bersihkanAngka, bersihkanId, bersihkanTeks, teksAtauNull } from "../cleaning/teks.js";
import { bersihkanKabKota, bersihkanProvinsi, masihBerbahasaInggris } from "../cleaning/wilayah.js";
import { parseDateTime } from "./dates.js";
import { normalizeSellerSku, parseSellerSku } from "./sku.js";
import { firstNonBlankIndex, headerAt, rowsToObjects, sheetRows } from "./workbook.js";

export const ORDER_REQUIRED_HEADERS = [
  "Order ID",
  "Order Status",
  "Seller SKU",
  "Quantity",
  "SKU Subtotal After Discount",
  "Created Time",
];

// 32 kolom terpilih dari bersihkan_pesanan.py / cek_kualitas.py
const SELECTED_COLUMNS = [
  "Order ID", "Order Status", "Order Substatus", "Cancelation/Return Type",
  "Normal or Pre-order", "SKU ID", "Seller SKU", "Product Name", "Variation", "Quantity",
  "Sku Quantity of return", "SKU Unit Original Price", "SKU Subtotal Before Discount",
  "SKU Platform Discount", "SKU Seller Discount", "SKU Subtotal After Discount",
  "Tracking ID", "Delivery Option", "Shipping Provider Name", "Province", "Regency and City",
  "Payment Method", "Weight(kg)", "Product Category", "Package ID", "Purchase Channel",
  "Order Channel", "Creator Handle", "Created Time", "Delivered Time", "Order Refund Amount",
  "Order Amount",
];

// Ekspor asli punya baris penjelasan kolom tepat di bawah header. File yang sudah
// dibersihkan tidak punya, jadi baris itu dilewati hanya kalau Order ID bukan angka.
function hasDescriptionRow(rows, headerIndex, header) {
  const idx = header.indexOf("Order ID");
  const first = String(rows[headerIndex + 1]?.[idx] ?? "").trim();
  return first !== "" && !/^\d+$/.test(first);
}

export function parseOrders(wb) {
  const sheet = wb.Sheets.OrderSKUList ?? wb.Sheets[wb.SheetNames[0]];
  const rows = sheetRows(sheet);
  const headerIndex = firstNonBlankIndex(rows);
  const header = headerAt(rows, headerIndex);
  const missing = ORDER_REQUIRED_HEADERS.filter((c) => !header.includes(c));
  if (missing.length) {
    return { fatal: `Kolom wajib tidak ditemukan: ${missing.join(", ")}`, lines: [], rejected: [] };
  }

  const skip = hasDescriptionRow(rows, headerIndex, header) ? 1 : 0;
  const objects = rowsToObjects(rows, headerIndex, skip);
  const lines = [];
  const rejected = [];
  let quantityNol = 0;
  let returLebih = 0;
  let adaRetur = 0;
  const wilayahBelumBaku = new Set();

  for (const o of objects) {
    const reject = (alasan) => rejected.push({ baris: o.__row, alasan });
    const { id: idPesanan, rusak } = bersihkanId(o["Order ID"]);
    const waktuDibuat = parseDateTime(o["Created Time"]);
    const sellerSku = normalizeSellerSku(bersihkanTeks(o["Seller SKU"]));
    const jumlah = bersihkanAngka(o.Quantity);
    const jumlahRetur = bersihkanAngka(o["Sku Quantity of return"]);
    if (jumlah <= 0) quantityNol += 1;
    if (jumlahRetur > 0) adaRetur += 1;
    if (jumlahRetur > jumlah) returLebih += 1;

    if (!idPesanan) { reject("Order ID kosong"); continue; }
    if (rusak) {
      reject(`Order ID rusak (${idPesanan}), kemungkinan file pernah disimpan ulang di Excel`);
      continue;
    }
    if (!waktuDibuat) {
      reject(`Tanggal pesanan tidak valid (${bersihkanTeks(o["Created Time"]) || "kosong"})`);
      continue;
    }
    if (!sellerSku) { reject("Seller SKU kosong"); continue; }
    if (jumlah <= 0) { reject("Quantity harus lebih dari 0"); continue; }

    const skuId = bersihkanId(o["SKU ID"]).id;
    const sku = parseSellerSku(sellerSku);
    const status = bersihkanTeks(o["Order Status"]) || "Selesai";
    const substatus = teksAtauNull(o["Order Substatus"]);
    const jenisBatalRetur = teksAtauNull(o["Cancelation/Return Type"]);
    const klasifikasi = klasifikasikanStatusRetur({ status, substatus, jenisBatalRetur });
    const provinsi = bersihkanProvinsi(o.Province);
    const kota = bersihkanKabKota(o["Regency and City"]);
    if (masihBerbahasaInggris(provinsi)) wilayahBelumBaku.add(provinsi);
    if (masihBerbahasaInggris(kota)) wilayahBelumBaku.add(kota);
    const hargaSatuan = bersihkanAngka(o["SKU Unit Original Price"]);
    const diskonPenjual = bersihkanAngka(o["SKU Seller Discount"]);

    lines.push({
      idPesanan,
      // Kalau SKU ID kosong, client memakai Seller SKU sebagai kunci baris.
      idSku: skuId || sellerSku,
      sellerSku,
      kodeKategori: sku.kodeKategori,
      labelKategori: sku.label,
      motif: sku.motif,
      variasi: teksAtauNull(o.Variation),
      namaProduk: teksAtauNull(o["Product Name"]),
      hargaJual: Math.max(0, Math.round(hargaSatuan - diskonPenjual / jumlah)),
      status,
      substatus,
      jenisBatalRetur,
      jenisPesanan: teksAtauNull(o["Normal or Pre-order"]),
      kanalPesanan: teksAtauNull(o["Order Channel"]),
      creatorHandle: teksAtauNull(o["Creator Handle"]),
      jumlah,
      jumlahRetur: Math.min(Math.max(jumlahRetur, 0), jumlah),
      hargaSatuan,
      subtotalSebelumDiskon: bersihkanAngka(o["SKU Subtotal Before Discount"]),
      diskonPenjual,
      diskonPlatform: bersihkanAngka(o["SKU Platform Discount"]),
      subtotalSetelahDiskon: bersihkanAngka(o["SKU Subtotal After Discount"]),
      kelompokStatus: klasifikasi.kelompokStatus,
      faseAlur: klasifikasi.faseAlur,
      nilaiPesanan: bersihkanAngka(o["Order Amount"], { kosongJadiNull: true }),
      ongkirSetelahDiskon: bersihkanAngka(o["Shipping Fee After Discount"], { kosongJadiNull: true }),
      metodePembayaran: teksAtauNull(o["Payment Method"]),
      waktuDibuat,
      waktuDibayar: parseDateTime(o["Paid Time"]),
      waktuSiapKirim: parseDateTime(o["RTS Time"]),
      waktuDikirim: parseDateTime(o["Shipped Time"]),
      waktuDiterima: parseDateTime(o["Delivered Time"]),
      waktuDibatalkan: parseDateTime(o["Cancelled Time"]),
      dibatalkanOleh: teksAtauNull(o["Cancel By"]),
      alasanBatal: teksAtauNull(o["Cancel Reason"]),
      idPelacakan: teksAtauNull(o["Tracking ID"]),
      jasaKirim: teksAtauNull(o["Shipping Provider Name"]),
      provinsi: provinsi || null,
      kota: kota || null,
    });
  }

  const kualitas = {
    ...profilKualitas(objects, header, {
      kolomTerpilih: SELECTED_COLUMNS,
      kolomId: "Order ID",
      kolomStatus: ["Order Status", "Order Substatus", "Cancelation/Return Type"],
      kolomWilayah: ["Province", "Regency and City"],
    }),
    cekQuantity: { quantityNolAtauKurang: quantityNol, adaRetur, returMelebihiQuantity: returLebih },
    wilayahBelumBaku: [...wilayahBelumBaku],
    kelompokStatus: hitungDistribusi(lines.map((l) => l.kelompokStatus)),
    faseAlur: hitungDistribusi(lines.map((l) => l.faseAlur)),
  };

  return { lines, rejected, kualitas };
}
