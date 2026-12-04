import { z } from "zod";
import { ORDER_STATUSES } from "../constants.js";

// .describe() otomatis menjadi deskripsi parameter di /docs.
export const listOrdersQuery = z
  .object({
    page: z.coerce.number().int().min(1).default(1).describe("Nomor halaman"),
    limit: z.coerce.number().int().min(1).max(100).default(20).describe("Jumlah data per halaman (maks. 100)"),
    status: z.enum(ORDER_STATUSES).optional().describe("Filter status pesanan"),
    dateFrom: z.iso.date().optional().describe("Tanggal awal (YYYY-MM-DD, WIB)"),
    dateTo: z.iso.date().optional().describe("Tanggal akhir (YYYY-MM-DD, WIB)"),
  })
  .refine((q) => !q.dateFrom || !q.dateTo || q.dateFrom <= q.dateTo, {
    message: "dateFrom tidak boleh setelah dateTo",
    path: ["dateFrom"],
  });

// Hanya untuk dokumentasi (tidak dipakai memvalidasi response).
export const orderListResponse = z.object({
  data: z.array(
    z.object({
      order_id: z.string(),
      status: z.string(),
      substatus: z.string().nullable(),
      order_type: z.enum(["normal", "preorder"]),
      order_channel: z.string().nullable(),
      payment_method: z.string().nullable(),
      order_amount: z.number().int().describe("Total bayar pembeli (Rp)"),
      order_refund_amount: z.number().int(),
      created_at: z.iso.datetime(),
      paid_at: z.iso.datetime().nullable(),
    }),
  ),
  meta: z.object({
    page: z.number().int(),
    limit: z.number().int(),
    total: z.number().int(),
    totalPages: z.number().int(),
  }),
});
