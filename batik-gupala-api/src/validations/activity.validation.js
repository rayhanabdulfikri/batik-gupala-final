import { z } from "zod";
import { paginationMeta, successResponse } from "../lib/response.js";

export const ACTIVITY_LEVELS = ["info", "sukses", "peringatan", "galat"];

const tanggal = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal YYYY-MM-DD");

export const listActivityQuery = z.object({
  page: z.coerce.number().int().min(1).default(1).describe("Nomor halaman"),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(200)
    .default(50)
    .describe("Jumlah data per halaman (maks. 200)"),
  q: z.string().trim().max(200).optional().describe("Cari judul, detail, nama, atau email pengguna"),
  level: z.enum(ACTIVITY_LEVELS).optional().describe("Filter tingkat aktivitas"),
  idPengguna: z.string().trim().min(1).max(100).optional().describe("Filter ID pengguna"),
  from: tanggal.optional().describe("Tanggal awal (YYYY-MM-DD)"),
  to: tanggal.optional().describe("Tanggal akhir (YYYY-MM-DD)"),
});

const pengguna = z.object({
  id: z.string(),
  nama: z.string().nullable(),
  email: z.string().nullable(),
  peran: z.string().nullable(),
});

const aktivitas = z.object({
  id: z.number().int(),
  waktu: z.string(),
  judul: z.string(),
  detail: z.string().nullable(),
  level: z.enum(ACTIVITY_LEVELS),
  pengguna: pengguna.nullable(),
});

export const activityListResponse = successResponse({
  data: z.array(aktivitas),
  meta: paginationMeta,
});

export const activityActorsResponse = successResponse({
  data: z.array(pengguna.extend({ jumlah: z.number().int() })),
});
