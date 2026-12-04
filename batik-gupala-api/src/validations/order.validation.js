import { z } from "zod";
import { ORDER_STATUSES } from "../constants.js";

export const listOrdersQuery = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    status: z.enum(ORDER_STATUSES).optional(),
    dateFrom: z.iso.date().optional(), // YYYY-MM-DD, zona waktu WIB
    dateTo: z.iso.date().optional(),
  })
  .refine((q) => !q.dateFrom || !q.dateTo || q.dateFrom <= q.dateTo, {
    message: "dateFrom tidak boleh setelah dateTo",
    path: ["dateFrom"],
  });
