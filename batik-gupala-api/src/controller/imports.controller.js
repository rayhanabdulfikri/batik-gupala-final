import { IMPORT_KIND_KEYS, IMPORT_KINDS } from "../constants.js";
import { HttpError } from "../lib/http-error.js";
import { buildPaginationMeta, sendSuccess } from "../lib/response.js";
import * as importsRepository from "../repositories/imports.repository.js";
import * as importService from "../services/import.service.js";

const toRiwayat = (r) => ({
  id: r.id,
  waktu: r.waktu,
  jenis: r.jenis,
  labelJenis: IMPORT_KINDS[r.jenis] ?? null,
  namaFile: r.nama_file,
  ukuranByte: r.ukuran_byte,
  diterima: r.diterima,
  duplikat: r.duplikat,
  ditolak: r.ditolak,
  status: r.status,
  pesanGalat: r.pesan_galat,
  pengguna: r.id_pengguna ? { id: r.id_pengguna, nama: r.nama_pengguna } : null,
});

export async function uploadImports(req, res) {
  const hasil = await importService.importFiles(req.files, req.user.id);
  const gagal = hasil.filter((h) => h.status === "Gagal").length;
  sendSuccess(res, hasil, {
    statusCode: 201,
    meta: { totalFile: hasil.length, berhasil: hasil.length - gagal, gagal },
  });
}

export async function listImports(req, res) {
  const { page, limit, q, jenis, status } = req.validated.query;
  const { rows, total } = await importsRepository.findAll({
    q,
    jenis,
    status,
    limit,
    offset: (page - 1) * limit,
  });
  sendSuccess(res, rows.map(toRiwayat), { meta: buildPaginationMeta({ page, limit, total }) });
}

export async function getImportSummary(_req, res) {
  const [ringkasan, sumber] = await Promise.all([
    importsRepository.summary(),
    importsRepository.storedCounts(),
  ]);
  sendSuccess(res, {
    totalBatch: ringkasan.total_batch,
    barisDiproses: ringkasan.baris_diproses,
    terakhirBerhasil: ringkasan.terakhir_berhasil,
    imporGagal: ringkasan.impor_gagal,
    // Urutan sama dengan kartu sumber di halaman Impor Data.
    sumber: IMPORT_KIND_KEYS.map((jenis) => {
      const s = sumber.find((row) => row.jenis === jenis);
      return {
        jenis,
        label: IMPORT_KINDS[jenis],
        barisTersimpan: s?.baris ?? 0,
        imporTerakhir: s?.impor_terakhir ?? null,
      };
    }),
  });
}

export async function getImport(req, res) {
  const { id } = req.validated.params;
  const riwayat = await importsRepository.findById(id);
  if (!riwayat) throw new HttpError(404, "NOT_FOUND", "Riwayat impor tidak ditemukan");
  const ditolak = await importsRepository.findRejectedRows(id, req.validated.query.limitDitolak);
  sendSuccess(res, {
    ...toRiwayat(riwayat),
    kualitas: riwayat.kualitas,
    barisDitolak: ditolak.map((d) => ({
      baris: d.nomor_baris,
      alasan: d.alasan,
      ...(d.sheet && { sheet: d.sheet }),
    })),
  });
}

// Hanya menghapus catatan riwayat. Data yang sudah tersimpan dari file itu tetap ada (sama dengan client).
export async function deleteImport(req, res) {
  const deleted = await importsRepository.remove(req.validated.params.id);
  if (!deleted) throw new HttpError(404, "NOT_FOUND", "Riwayat impor tidak ditemukan");
  sendSuccess(res, { id: req.validated.params.id });
}
