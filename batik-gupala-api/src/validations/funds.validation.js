import { z } from "zod";
import { successResponse } from "../lib/response.js";

// ---------- request ----------
const tanggal = (label) => z.iso.date("Tanggal harus berformat YYYY-MM-DD").optional().describe(`${label} (YYYY-MM-DD, WIB)`);

const daftarTanggal = z
  .string()
  .trim()
  .min(1)
  .transform((v) => [...new Set(v.split(",").map((d) => d.trim()).filter(Boolean))].sort())
  .pipe(z.array(z.iso.date("Tanggal harus berformat YYYY-MM-DD")).min(1).max(366, "Maksimal 366 tanggal"))
  .optional()
  .describe("Tanggal tertentu yang dipilih, pisahkan dengan koma. Bila diisi, dateFrom/dateTo diabaikan");

const urutanTanggal = (q) => !q.dateFrom || !q.dateTo || q.dateFrom <= q.dateTo;
const pesanUrutan = { message: "dateFrom tidak boleh setelah dateTo", path: ["dateFrom"] };

export const fundsPeriodQuery = z
  .object({
    dateFrom: tanggal("Tanggal awal"),
    dateTo: tanggal("Tanggal akhir"),
    days: daftarTanggal,
  })
  .strict()
  .refine(urutanTanggal, pesanUrutan);

export const adInvoicesQuery = z
  .object({
    dateFrom: tanggal("Tanggal terbit invoice awal; kosong = invoice paling awal"),
    dateTo: tanggal("Tanggal terbit invoice akhir; kosong = invoice paling akhir"),
  })
  .strict()
  .refine(urutanTanggal, pesanUrutan);

// ---------- response (dokumentasi) ----------
const tgl = z.string().nullable().describe("YYYY-MM-DD");
const jumlahNominal = z.object({ jumlah: z.number().int(), nominal: z.number() });
const periode = z.object({ dari: tgl, sampai: tgl, tanggal: z.array(z.string()).nullable() });

const piutang = z.object({
  idPesanan: z.string(),
  tanggalPesanan: tgl,
  status: z.string().describe("Status pesanan; Unmatched bila tidak ada di Semua pesanan"),
  substatus: z.string(),
  kategori: z.enum(["Perlu Dikirim", "Sedang Transit", "Terkirim, Menunggu Penyelesaian"]),
  jenisBatalRetur: z.string(),
  waktuDikirim: tgl,
  waktuDiterima: tgl,
  metodePembayaran: z.string(),
  jasaKirim: z.string(),
  estimasiPenyelesaian: tgl.describe("Estimasi tanggal cair"),
  alasan: z.string(),
  nominal: z.number().nullable().describe("Estimasi penyelesaian dari snapshot; null = belum direkonsiliasi"),
  adaDiStatusPembayaran: z.boolean(),
  unmatched: z.boolean(),
  melewatiEstimasi: z.boolean(),
  statusTidakSesuai: z.boolean(),
  umurHari: z.number().int().nullable(),
  dasarUmur: z.enum(["Sejak Terkirim", "Sejak Dikirim", "Sejak Dipesan"]),
  kelompokUmur: z.enum(["0–1 hari", "2–3 hari", "> 3 hari"]),
  rincian: z.array(
    z.object({
      idSku: z.string().nullable(),
      sellerSku: z.string().nullable(),
      namaProduk: z.string().nullable(),
      namaSku: z.string().nullable(),
      jumlah: z.number(),
      nilaiBersih: z.number().nullable().describe("Subtotal setelah diskon (baris Semua pesanan)"),
      estimasiNominal: z.number().nullable().describe("Estimasi penyelesaian (baris Status Pembayaran)"),
    }),
  ),
});

export const receivablesResponse = successResponse({
  data: z.object({
    periode,
    snapshot: z
      .object({
        waktuPengunduhan: z.string().nullable(),
        namaFile: z.string(),
        totalEstimasi: z.number().describe("Jumlah seluruh estimasi penyelesaian di snapshot terbaru"),
      })
      .nullable(),
    ringkasan: z.object({
      totalPiutang: z.number(),
      jumlahPesanan: z.number().int(),
      perluDikirim: jumlahNominal,
      sedangTransit: jumlahNominal,
      terkirimMenunggu: jumlahNominal,
      melewatiEstimasi: jumlahNominal,
      belumDirekonsiliasi: z.number().int(),
      unmatched: z.number().int(),
      jumlahRetur: z.number().int(),
      statusDominan: z.string(),
    }),
    komposisiStatus: z.array(z.object({ nama: z.string(), jumlah: z.number().int(), nominal: z.number(), warna: z.string() })),
    distribusiUmur: z.array(z.object({ nama: z.string(), jumlah: z.number().int(), nominal: z.number() })),
    trenSnapshot: z.array(
      z.object({
        label: z.string().describe("Tanggal pengunduhan (YYYY-MM-DD), atau nama file bila tanggalnya kosong"),
        waktuPengunduhan: z.string().nullable(),
        nominal: z.number(),
        jumlahPesanan: z.number().int(),
      }),
    ),
    piutang: z.array(piutang),
    retur: z.array(
      z.object({
        idPesanan: z.string(),
        tanggalPesanan: tgl,
        status: z.string(),
        jenisBatalRetur: z.string(),
        keterangan: z.string(),
        nominalSnapshot: z.number(),
        statusTidakSesuai: z.boolean(),
      }),
    ),
  }),
});

export const withdrawalsResponse = successResponse({
  data: z.object({
    periode,
    ringkasan: z.object({
      totalEarnings: z.number().describe("Dana masuk saldo TikTok, hanya transaksi berhasil"),
      totalWithdrawal: z.number().describe("Dana ditarik ke bank (nilai positif), hanya transaksi berhasil"),
      netMovement: z.number(),
      jumlahEarnings: z.number().int(),
      earningsBerhasil: z.number().int(),
      jumlahWithdrawal: z.number().int(),
      withdrawalBerhasil: z.number().int(),
      pendingAtauBermasalah: z.number().int(),
      totalTransaksi: z.number().int(),
    }),
    laporanPendapatan: z
      .object({
        jumlahPenyelesaian: z.number().describe("Sheet Laporan!F6 file Pendapatan"),
        periodeMulai: z.string(),
        periodeSelesai: z.string(),
      })
      .nullable(),
    harian: z.array(
      z.object({
        tanggal: z.string(),
        earnings: z.number(),
        withdrawal: z.number(),
        net: z.number(),
        kumulatif: z.number(),
      }),
    ),
    transaksi: z.array(
      z.object({
        idReferensi: z.string(),
        jenis: z.string().describe("Earnings atau Withdrawal"),
        tanggalPermintaan: tgl,
        waktuPermintaan: z.string().nullable(),
        tanggalBerhasil: tgl,
        waktuBerhasil: z.string().nullable(),
        tanggalEfektif: tgl.describe("Tanggal berhasil bila berhasil, selain itu tanggal permintaan"),
        nominal: z.number().describe("Withdrawal bernilai negatif"),
        status: z.string(),
        berhasil: z.boolean(),
        rekeningBank: z.string().describe("Sudah disamarkan, hanya 4 digit terakhir"),
      }),
    ),
  }),
});

export const adInvoicesResponse = successResponse({
  data: z.object({
    cakupan: z.object({
      invoiceDari: tgl,
      invoiceSampai: tgl,
      jumlahInvoice: z.number().int(),
      jumlahHariInvoice: z.number().int(),
      totalInvoice: z.number(),
      productListDari: tgl,
      productListSampai: tgl,
      jumlahHariProductList: z.number().int(),
      irisanDari: tgl,
      irisanSampai: tgl,
      samaPersis: z.boolean(),
      status: z.enum(["empty", "noProductList", "noInvoice", "exact", "partial", "none"]),
    }),
    periode: z.object({ dari: tgl, sampai: tgl }),
    ringkasan: z.object({
      denganPajak: z.number(),
      tanpaPajak: z.number(),
      pajak: z.number(),
      belumDibayar: z.number(),
      jumlahInvoice: z.number().int(),
    }),
    harian: z.array(z.object({ tanggal: z.string(), biaya: z.number() })),
    invoice: z.array(
      z.object({
        noInvoice: z.string(),
        tanggal: tgl,
        namaAkun: z.string(),
        tanpaPajak: z.number(),
        pajak: z.number(),
        denganPajak: z.number(),
        statusInvoice: z.string(),
        statusPembayaran: z.string(),
        sisaTagihan: z.number(),
      }),
    ),
    opsiStatusInvoice: z.array(z.string()),
    opsiStatusPembayaran: z.array(z.string()),
  }),
});
