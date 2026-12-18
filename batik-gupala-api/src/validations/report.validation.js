import { z } from "zod";
import { successResponse } from "../lib/response.js";
import { fundsPeriodQuery } from "./funds.validation.js";

// ---------- request ----------
// Sama dengan periode Dana TikTok: dateFrom, dateTo, dan days (daftar tanggal tertentu).
export const financialReportQuery = fundsPeriodQuery;

// ---------- response (dokumentasi) ----------
const tgl = z.string().nullable().describe("YYYY-MM-DD");
const persen = z.number().nullable().describe("Rasio 0–1; null bila pembaginya 0");
const nilaiPersen = z.object({ nilai: z.number(), persen });
const rincianPenjualan = z.object({
  subtotalSebelumDiskon: z.number().describe("SKU Subtotal Before Discount"),
  diskonPenjual: z.number().describe("SKU Seller Discount (positif)"),
  setelahDiskonPenjual: z.number(),
});

export const financialReportResponse = successResponse({
  data: z.object({
    periode: z.object({
      dari: tgl.describe("Tanggal awal; tanpa dateFrom = tanggal pesanan paling awal"),
      sampai: tgl.describe("Tanggal akhir; tanpa dateTo = tanggal pesanan paling akhir"),
      tanggal: z.array(z.string()).nullable(),
    }),
    rentangData: z.object({ min: tgl, max: tgl }).describe("Tanggal pesanan paling awal dan paling akhir"),
    namaBisnis: z.string().nullable().describe("Dari Pengaturan; null bila belum diisi"),
    pembaruanData: z.string().nullable().describe("Waktu impor terakhir yang berhasil"),
    pesanan: z.object({
      total: z.number().int().describe("Jumlah Order ID unik"),
      selesai: z.number().int(),
      dikirim: z.number().int(),
      dibatalkan: z.number().int(),
      returRefund: z.number().int(),
      perStatus: z.array(z.object({ nama: z.string(), jumlah: z.number().int() })),
    }),
    penjualan: rincianPenjualan.extend({
      dibatalkan: rincianPenjualan,
      returRefund: rincianPenjualan.extend({ jumlahUnitRetur: z.number().int() }),
      omzet: z.number().describe("Setelah diskon penjual - dibatalkan - return/refund"),
    }),
    biayaPlatform: z.object({
      rinci: z.boolean().describe("true bila rincian 41 komponen tersedia"),
      sumber: z
        .enum(["records", "scaled", "summary", "alokasi"])
        .describe(
          "records = per pesanan (Status Pembayaran + Detail pesanan); scaled = sheet Laporan diskalakan ke " +
            "periode; summary = sheet Laporan apa adanya; alokasi = tanpa rincian, memakai fee per pesanan",
        ),
      komponen: z.array(z.object({ label: z.string(), nilai: z.number() })).describe("41 komponen, biaya bernilai negatif"),
      total: z.number().describe("Jumlah 41 komponen (negatif = potongan)"),
      alokasiPesanan: z.number().describe("Total fee per pesanan (positif), termasuk estimasi 18,7%"),
      pesananEstimasi: z.number().int().describe("Pesanan valid yang fee-nya masih estimasi"),
    }),
    revenue: nilaiPersen.describe("Omzet + total biaya platform; persen terhadap setelah diskon penjual"),
    hpp: z.object({
      perKategori: z.array(z.object({ kode: z.string(), label: z.string(), unit: z.number(), total: z.number() })),
      total: z.number(),
      persen: persen.describe("Terhadap revenue"),
      skuTanpaHpp: z.number().int().describe("Seller SKU terjual yang HPP-nya masih 0"),
    }),
    labaKotor: z.object({ nilai: z.number(), margin: persen.describe("Terhadap revenue") }),
    marketing: z.object({
      sumber: z.enum(["invoice", "campaigns", "none"]),
      rincian: z.array(z.object({ label: z.string(), nilai: z.number(), persen })),
      total: z.number(),
      persen: persen.describe("Terhadap laba kotor"),
    }),
    labaBersih: z.object({ nilai: z.number(), margin: persen.describe("Terhadap omzet") }),
    rekonsiliasi: z.object({
      piutang: nilaiPersen.describe("Total piutang (sama dengan tab Piutang); persen terhadap laba bersih"),
      pencairan: z.object({
        nilai: z.number().describe("Jumlah penyelesaian pembayaran untuk Order ID pada periode"),
        persen,
        adaData: z.boolean().describe("false bila file Pendapatan belum diimpor"),
        pesananTercakup: z.number().int(),
      }),
    }),
  }),
});
