import { z } from "zod";
import { ORDER_STATUSES } from "../constants.js";
import { paginationMeta, successResponse } from "../lib/response.js";

// .describe() otomatis menjadi deskripsi parameter di /docs.
export const listOrdersQuery = z
  .object({
    page: z.coerce.number().int().min(1).default(1).describe("Nomor halaman"),
    limit: z.coerce.number().int().min(1).max(100).default(20).describe("Jumlah data per halaman (maks. 100)"),
    // Teks bebas: ekspor TikTok bisa memunculkan status baru di luar daftar ini.
    status: z.string().trim().min(1).max(50).optional()
      .describe(`Filter status pesanan, misalnya ${ORDER_STATUSES.join(", ")}`),
    q: z.string().trim().max(30).optional().describe("Cari sebagian Order ID"),
    dateFrom: z.iso.date().optional().describe("Tanggal awal (YYYY-MM-DD, WIB)"),
    dateTo: z.iso.date().optional().describe("Tanggal akhir (YYYY-MM-DD, WIB)"),
  })
  .refine((q) => !q.dateFrom || !q.dateTo || q.dateFrom <= q.dateTo, {
    message: "dateFrom tidak boleh setelah dateTo",
    path: ["dateFrom"],
  });

const wib = z.string().describe("Waktu WIB, ISO 8601 dengan offset +07:00");

// Hanya untuk dokumentasi (tidak dipakai memvalidasi response).
export const orderListResponse = successResponse({
  data: z.array(
    z.object({
      idPesanan: z.string(),
      status: z.string(),
      substatus: z.string().nullable(),
      kelompokStatus: z.array(z.string()).describe("Hasil klasifikasi cleaning data per SKU di pesanan ini"),
      jenisPesanan: z.string().nullable().describe("Normal atau Pre-order"),
      kanalPesanan: z.string().nullable(),
      metodePembayaran: z.string().nullable(),
      nilaiPesanan: z.number().nullable().describe("Total bayar pembeli (Rp)"),
      subtotalSetelahDiskon: z.number().describe("Jumlah subtotal SKU setelah diskon (Rp)"),
      ongkirSetelahDiskon: z.number().nullable(),
      jumlahSku: z.number().int(),
      jumlahBarang: z.number().int(),
      jumlahRetur: z.number().int(),
      jasaKirim: z.string().nullable(),
      provinsi: z.string().nullable(),
      kota: z.string().nullable(),
      waktuDibuat: wib,
      waktuDibayar: wib.nullable(),
      waktuDibatalkan: wib.nullable(),
    }),
  ),
  meta: paginationMeta,
});
