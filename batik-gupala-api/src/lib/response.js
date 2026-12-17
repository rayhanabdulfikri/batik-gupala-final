import { z } from "zod";

// Format respons sesuai batik-gupala-app/docs/API_CONTRACT.md:
//   sukses: { status: "success", data, meta? }   meta hanya untuk daftar terpaginasi
//   gagal : { status: "fail", code, message, errors? }   lihat middlewares/error.middleware.js
export function sendSuccess(res, data, { statusCode = 200, meta } = {}) {
  return res.status(statusCode).json({ status: "success", data, ...(meta && { meta }) });
}

// Untuk dokumentasi /docs: bungkus skema data dengan format sukses.
export const successResponse = (shape) => z.object({ status: z.literal("success"), ...shape });

export const paginationMeta = z.object({
  page: z.number().int(),
  limit: z.number().int(),
  total: z.number().int(),
  totalPages: z.number().int(),
});

export const buildPaginationMeta = ({ page, limit, total }) => ({
  page,
  limit,
  total,
  totalPages: Math.ceil(total / limit),
});
