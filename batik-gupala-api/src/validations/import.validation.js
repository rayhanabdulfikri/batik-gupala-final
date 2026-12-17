import { z } from "zod";
import {
  CLEAR_DATA_CONFIRMATION,
  IMPORT_KIND_KEYS,
  IMPORT_KINDS,
  IMPORT_LIMITS,
  IMPORT_STATUSES,
} from "../constants.js";
import { paginationMeta, successResponse } from "../lib/response.js";

const jenisDescription = `Jenis file: ${Object.entries(IMPORT_KINDS)
  .map(([k, v]) => `${k} (${v})`)
  .join(", ")}`;

// ---------- request ----------
export const listImportsQuery = z.object({
  page: z.coerce.number().int().min(1).default(1).describe("Nomor halaman"),
  limit: z.coerce.number().int().min(1).max(100).default(20).describe("Jumlah data per halaman (maks. 100)"),
  q: z.string().trim().max(200).optional().describe("Cari ID batch atau nama file"),
  jenis: z.enum(IMPORT_KIND_KEYS).optional().describe(jenisDescription),
  status: z.enum(IMPORT_STATUSES).optional().describe("Filter status impor"),
});

export const importIdParams = z.object({
  id: z.coerce
    .number({ error: "ID impor harus berupa angka" })
    .int("ID impor tidak valid")
    .positive("ID impor tidak valid")
    .describe("ID batch impor"),
});

export const importDetailQuery = z.object({
  limitDitolak: z.coerce.number().int().min(1).max(5000).default(1000)
    .describe("Jumlah maksimal baris ditolak yang dikembalikan"),
});

export const dataQualityQuery = z.object({
  jenis: z.enum(IMPORT_KIND_KEYS).optional().describe(`${jenisDescription}. Kosong = semua sumber`),
});

export const clearDataBody = z.object({
  konfirmasi: z.literal(CLEAR_DATA_CONFIRMATION, {
    error: `Ketik "${CLEAR_DATA_CONFIRMATION}" untuk mengosongkan data`,
  }),
});

// Untuk /docs saja: multer yang membaca body multipart, bukan zod.
export const uploadRequestBody = {
  contentType: "multipart/form-data",
  description: `Maksimal ${IMPORT_LIMITS.maxFiles} file, masing-masing ${IMPORT_LIMITS.maxFileSize / 1024 / 1024} MB. Jenis file dikenali dari nama sheet dan kolomnya.`,
  schema: {
    type: "object",
    required: ["files"],
    properties: {
      files: {
        type: "array",
        items: { type: "string", format: "binary" },
        description: "File .xlsx atau .csv hasil ekspor TikTok Shop Seller Center",
      },
    },
  },
};

// ---------- response (hanya untuk dokumentasi) ----------
const jenisNullable = z.enum(IMPORT_KIND_KEYS).nullable();
const barisDitolak = z.object({
  baris: z.number().int().describe("Nomor baris di Excel"),
  alasan: z.string(),
  sheet: z.string().optional(),
});

export const uploadResponse = successResponse({
  data: z.array(
    z.object({
      idImpor: z.number().int(),
      waktu: z.iso.datetime(),
      namaFile: z.string(),
      jenis: jenisNullable,
      labelJenis: z.string().nullable(),
      status: z.enum(IMPORT_STATUSES),
      diterima: z.number().int().describe("Baris baru"),
      duplikat: z.number().int().describe("Baris yang sudah ada lalu diperbarui"),
      ditolak: z.number().int(),
      barisDitolak: z.array(barisDitolak).describe("Maksimal 20 baris pertama"),
      pesan: z.string().nullable(),
      info: z.record(z.string(), z.unknown()).describe("Info tambahan per jenis file"),
    }),
  ),
  meta: z.object({ totalFile: z.number().int(), berhasil: z.number().int(), gagal: z.number().int() }),
});

const riwayat = z.object({
  id: z.number().int(),
  waktu: z.iso.datetime(),
  jenis: jenisNullable,
  labelJenis: z.string().nullable(),
  namaFile: z.string(),
  ukuranByte: z.number().int().nullable(),
  diterima: z.number().int(),
  duplikat: z.number().int(),
  ditolak: z.number().int(),
  status: z.enum(IMPORT_STATUSES),
  pesanGalat: z.string().nullable(),
  pengguna: z.object({ id: z.string(), nama: z.string() }).nullable(),
});

export const importListResponse = successResponse({
  data: z.array(riwayat),
  meta: paginationMeta,
});

export const importDetailResponse = successResponse({
  data: riwayat.extend({
    kualitas: z.record(z.string(), z.unknown()).describe("Profil kualitas file (port cek_kualitas.py)"),
    barisDitolak: z.array(barisDitolak),
  }),
});

export const importSummaryResponse = successResponse({
  data: z.object({
    totalBatch: z.number().int(),
    barisDiproses: z.number().int(),
    terakhirBerhasil: z.iso.datetime().nullable(),
    imporGagal: z.number().int(),
    sumber: z.array(
      z.object({
        jenis: z.enum(IMPORT_KIND_KEYS),
        label: z.string(),
        barisTersimpan: z.number().int(),
        imporTerakhir: z.iso.datetime().nullable(),
      }),
    ),
  }),
});

export const dataQualityResponse = successResponse({
  data: z.object({
    jenis: jenisNullable,
    metrik: z.object({
      kelengkapan: z.number().nullable().describe("Persen baris diterima (baru + diperbarui) dari total baris"),
      validitas: z.number().nullable().describe("Persen baris lolos validasi"),
      duplikat: z.number().int(),
      konsistensiSkema: z.number().nullable().describe("Persen batch yang tidak gagal"),
      pembaruanTerakhir: z.iso.datetime().nullable(),
      cakupanSumber: z.object({ ada: z.number().int(), total: z.number().int(), jenis: z.array(z.string()) }),
      totalBatch: z.number().int(),
      totalBaris: z.number().int(),
    }),
    masalah: z.array(
      z.object({
        id: z.string(),
        tingkat: z.enum(["Critical Error", "Warning", "Info"]),
        jenis: z.string(),
        jumlah: z.number().int(),
        rekomendasi: z.string(),
      }),
    ),
    profilTerakhir: z
      .object({
        idImpor: z.number().int(),
        jenis: jenisNullable,
        namaFile: z.string(),
        waktu: z.iso.datetime(),
        kualitas: z.record(z.string(), z.unknown()),
      })
      .nullable(),
  }),
});

export const deleteImportResponse = successResponse({
  data: z.object({ id: z.number().int().describe("ID batch yang dihapus") }),
});

export const clearDataResponse = successResponse({
  data: z.object({ tabelDikosongkan: z.array(z.string()) }),
});
