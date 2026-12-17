import { IMPORT_KIND_KEYS } from "../constants.js";
import { sendSuccess } from "../lib/response.js";
import * as qualityRepository from "../repositories/data-quality.repository.js";

const persen = (bagian, total) => (total === 0 ? null : Math.round((bagian / total) * 1000) / 10);

// Metrik dan daftar masalah disamakan dengan halaman Kualitas Data di client,
// ditambah masalah dari aturan cleaning data (wilayah belum baku, status perlu dicek).
export async function getDataQuality(req, res) {
  const { jenis } = req.validated.query;
  const [batch, jenisTerimpor, isu, profil] = await Promise.all([
    qualityRepository.batchStats(jenis),
    qualityRepository.importedKinds(),
    qualityRepository.dataIssues(),
    qualityRepository.latestProfile(jenis),
  ]);

  const totalBaris = batch.diterima + batch.duplikat + batch.ditolak;
  const metrik = {
    kelengkapan: persen(batch.diterima + batch.duplikat, totalBaris),
    validitas: persen(totalBaris - batch.ditolak, totalBaris),
    duplikat: batch.duplikat,
    konsistensiSkema: persen(batch.batch_sesuai_skema, batch.total_batch),
    pembaruanTerakhir: batch.pembaruan_terakhir,
    cakupanSumber: { ada: jenisTerimpor.length, total: IMPORT_KIND_KEYS.length, jenis: jenisTerimpor },
    totalBatch: batch.total_batch,
    totalBaris,
  };

  const masalah = [
    {
      id: "rejected",
      tingkat: "Critical Error",
      jenis: "Baris ditolak saat validasi",
      jumlah: batch.ditolak,
      rekomendasi: "Periksa Order ID, tanggal, SKU, dan Quantity pada file sumber. Detail ada di Riwayat Impor.",
    },
    {
      id: "province",
      tingkat: "Warning",
      jenis: "Provinsi tidak diketahui",
      jumlah: isu.provinsi_kosong,
      rekomendasi: "Lengkapi kolom Province pada ekspor pesanan.",
    },
    {
      id: "region",
      tingkat: "Warning",
      jenis: "Nama wilayah belum baku",
      jumlah: isu.wilayah_belum_baku,
      rekomendasi: "Masih ada kata bahasa Inggris (West, Regency, City). Tambahkan ke kamus wilayah di src/lib/cleaning/wilayah.js.",
    },
    {
      id: "status",
      tingkat: "Warning",
      jenis: "Kombinasi status pesanan perlu dicek",
      jumlah: isu.status_perlu_dicek,
      rekomendasi: "Ada kombinasi status, substatus, dan jenis batal/retur yang belum dikenali aturan klasifikasi.",
    },
    {
      id: "hpp",
      tingkat: "Warning",
      jenis: "Produk tanpa HPP aktual",
      jumlah: isu.produk_tanpa_hpp,
      rekomendasi: "Isi HPP di halaman Produk agar laba akurat.",
    },
    {
      id: "duplicate",
      tingkat: "Info",
      jenis: "Baris duplikat digabung",
      jumlah: batch.duplikat,
      rekomendasi: "Tidak perlu tindakan; data tidak dihitung dua kali.",
    },
  ];

  sendSuccess(res, {
    jenis: jenis ?? null,
    metrik,
    masalah,
    profilTerakhir: profil && {
      idImpor: profil.id,
      jenis: profil.jenis,
      namaFile: profil.nama_file,
      waktu: profil.waktu,
      kualitas: profil.kualitas,
    },
  });
}
