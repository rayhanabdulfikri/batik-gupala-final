import { HttpError } from "../lib/http-error.js";

// Format gagal sesuai API_CONTRACT.md: { status: "fail", message, errors: [{ field, message }] }.
// code tambahan supaya client bisa membedakan jenis galat tanpa membaca pesan.
const fail = (res, status, code, message, errors) =>
  res.status(status).json({ status: "fail", code, message, ...(errors?.length && { errors }) });

export function notFound(req, _res, next) {
  next(new HttpError(404, "NOT_FOUND", `Rute ${req.method} ${req.originalUrl} tidak ditemukan`));
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, _req, res, _next) {
  if (err instanceof HttpError) {
    return fail(res, err.status, err.code, err.message, err.details);
  }
  if (err.type === "entity.parse.failed") {
    return fail(res, 400, "INVALID_JSON", "Body bukan JSON yang valid");
  }
  console.error(err);
  return fail(res, 500, "INTERNAL_ERROR", "Terjadi kesalahan pada server");
}
