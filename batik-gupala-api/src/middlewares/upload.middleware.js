import path from "node:path";
import multer from "multer";
import { IMPORT_LIMITS } from "../constants.js";
import { HttpError } from "../lib/http-error.js";

// File disimpan di memori: langsung di-parse lalu dibuang, tidak pernah ditulis ke disk.
const upload = multer({
  storage: multer.memoryStorage(),
  defParamCharset: "utf8", // nama file dengan huruf non-ASCII tetap terbaca benar
  limits: { fileSize: IMPORT_LIMITS.maxFileSize, files: IMPORT_LIMITS.maxFiles },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (IMPORT_LIMITS.extensions.includes(ext)) return cb(null, true);
    cb(
      new HttpError(
        400,
        "UNSUPPORTED_FILE",
        `Format file ${file.originalname} tidak didukung. Gunakan .xlsx atau .csv.`,
      ),
    );
  },
});

const MULTER_MESSAGES = {
  LIMIT_FILE_SIZE: [413, `Ukuran file melebihi ${IMPORT_LIMITS.maxFileSize / 1024 / 1024} MB.`],
  LIMIT_FILE_COUNT: [400, `Maksimal ${IMPORT_LIMITS.maxFiles} file sekali unggah.`],
  LIMIT_UNEXPECTED_FILE: [400, 'File harus dikirim di field "files".'],
};

export function uploadImportFiles(req, res, next) {
  upload.array("files", IMPORT_LIMITS.maxFiles)(req, res, (err) => {
    if (err instanceof multer.MulterError) {
      const [status, message] = MULTER_MESSAGES[err.code] ?? [400, err.message];
      return next(new HttpError(status, err.code, message));
    }
    if (err) return next(err);
    if (!req.files?.length) {
      return next(new HttpError(400, "NO_FILE", 'Pilih minimal satu file di field "files".'));
    }
    next();
  });
}
