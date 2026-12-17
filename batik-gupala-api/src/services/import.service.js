// Alur impor satu file, langsung di dalam request (tanpa message broker):
// parse -> simpan dalam satu transaksi -> catat riwayat_impor + baris ditolak -> log aktivitas.
// Kalau parse atau simpan gagal, perubahan data dibatalkan dan riwayat tetap dicatat sebagai Gagal.
import { pool } from "../config/db.js";
import { IMPORT_KINDS } from "../constants.js";
import { parseImportFile, UnreadableFileError } from "../lib/importers/index.js";
import * as activityRepository from "../repositories/activity.repository.js";
import * as importsRepository from "../repositories/imports.repository.js";
import * as writer from "../repositories/import-writer.repository.js";

const WRITERS = {
  orders: writer.writeOrders,
  earnings: writer.writeEarnings,
  unsettled: writer.writeUnsettled,
  invoice: writer.writeInvoices,
  productList: writer.writeProductList,
};

// Jumlah baris ditolak yang ikut dikirim di respons upload. Selengkapnya lewat GET /imports/:id.
const REJECTED_PREVIEW = 20;

async function recordFailure({ jenis = null, namaFile, ukuranByte, pesan, kualitas, rejected = [], idPengguna }) {
  const db = await pool.connect();
  try {
    await db.query("BEGIN");
    const riwayat = await importsRepository.insert(db, {
      jenis,
      namaFile,
      ukuranByte,
      diterima: 0,
      duplikat: 0,
      ditolak: rejected.length,
      status: "Gagal",
      pesanGalat: pesan,
      kualitas,
      idPengguna,
    });
    await importsRepository.insertRejectedRows(db, riwayat.id, rejected);
    await activityRepository.log(db, {
      judul: "Impor data gagal",
      detail: `${IMPORT_KINDS[jenis] ?? "File"} · ${namaFile}: ${pesan}`,
      level: "galat",
      idPengguna,
    });
    await db.query("COMMIT");
    return riwayat;
  } catch (err) {
    await db.query("ROLLBACK");
    throw err;
  } finally {
    db.release();
  }
}

function result({ riwayat, jenis, namaFile, status, diterima = 0, duplikat = 0, rejected = [], pesan = null, info = {} }) {
  return {
    idImpor: riwayat.id,
    waktu: riwayat.waktu,
    namaFile,
    jenis,
    labelJenis: IMPORT_KINDS[jenis] ?? null,
    status,
    diterima,
    duplikat,
    ditolak: rejected.length,
    barisDitolak: rejected.slice(0, REJECTED_PREVIEW),
    pesan,
    info,
  };
}

export async function importFile(file, idPengguna) {
  const namaFile = file.originalname;
  const ukuranByte = file.size;

  let parsed;
  try {
    parsed = parseImportFile(file.buffer, namaFile);
  } catch (err) {
    if (!(err instanceof UnreadableFileError)) console.error(err);
    const pesan = err instanceof UnreadableFileError ? err.message : "File tidak bisa diproses.";
    const riwayat = await recordFailure({ namaFile, ukuranByte, pesan, idPengguna });
    return result({ riwayat, jenis: null, namaFile, status: "Gagal", pesan });
  }

  const jenis = parsed.kind;
  if (parsed.fatal) {
    const riwayat = await recordFailure({ jenis, namaFile, ukuranByte, pesan: parsed.fatal, kualitas: parsed.kualitas, idPengguna });
    return result({ riwayat, jenis, namaFile, status: "Gagal", pesan: parsed.fatal });
  }

  const db = await pool.connect();
  try {
    await db.query("BEGIN");
    const { diterima, duplikat, ...info } = await WRITERS[jenis](db, parsed, { namaFile });
    const tersimpan = diterima + duplikat;
    const rejected = parsed.rejected;
    const semuaDitolak = tersimpan === 0 && rejected.length > 0;
    const status = semuaDitolak ? "Gagal" : rejected.length ? "Sebagian" : "Selesai";
    const pesan = semuaDitolak ? "Semua baris ditolak saat validasi." : null;

    const riwayat = await importsRepository.insert(db, {
      jenis,
      namaFile,
      ukuranByte,
      diterima,
      duplikat,
      ditolak: rejected.length,
      status,
      pesanGalat: pesan,
      kualitas: parsed.kualitas,
      idPengguna,
    });
    await importsRepository.insertRejectedRows(db, riwayat.id, rejected);
    if (tersimpan > 0) {
      await db.query(
        `UPDATE pengaturan_toko
            SET sumber_data = CASE WHEN sumber_data = 'dummy' THEN 'dummy' ELSE 'import' END,
                diperbarui_pada = now()`,
      );
    }
    await activityRepository.log(db, {
      judul: status === "Gagal" ? "Impor data gagal" : "Impor data selesai",
      detail: `${IMPORT_KINDS[jenis]} · ${namaFile}`,
      level: status === "Selesai" ? "sukses" : status === "Sebagian" ? "peringatan" : "galat",
      idPengguna,
    });
    await db.query("COMMIT");
    return result({ riwayat, jenis, namaFile, status, diterima, duplikat, rejected, pesan, info });
  } catch (err) {
    await db.query("ROLLBACK");
    console.error(`Impor ${namaFile} gagal disimpan:`, err);
    // Pesan dari PostgreSQL (misalnya pelanggaran constraint) membantu superadmin memperbaiki file.
    const pesan = `Data tidak bisa disimpan: ${err.detail ?? err.message}`;
    const riwayat = await recordFailure({ jenis, namaFile, ukuranByte, pesan, kualitas: parsed.kualitas, idPengguna });
    return result({ riwayat, jenis, namaFile, status: "Gagal", pesan });
  } finally {
    db.release();
  }
}

// File diproses berurutan supaya dua file yang menyentuh baris yang sama tidak saling mengunci.
export async function importFiles(files, idPengguna) {
  const hasil = [];
  for (const file of files) hasil.push(await importFile(file, idPengguna));
  return hasil;
}
