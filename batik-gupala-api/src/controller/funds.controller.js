import { sendSuccess } from "../lib/response.js";
import { calculateAdvertising } from "../lib/funds/advertising.js";
import { calculateReceivables, parseIsoDate } from "../lib/funds/receivables.js";
import { calculateWithdrawals, maskBankAccount } from "../lib/funds/withdrawals.js";
import * as fundsRepository from "../repositories/funds.repository.js";

// Halaman Dana TikTok: Piutang, Penarikan & Settlement, dan Biaya Iklan.
// Perhitungan memakai kalkulator yang sama dengan client; di sini hanya memuat data dan
// mengubah hasilnya ke kunci bahasa Indonesia.

const periodeDari = ({ dateFrom, dateTo, days }) => ({
  dari: dateFrom ?? null,
  sampai: dateTo ?? null,
  tanggal: days ?? null,
});

const kalkulatorPeriode = ({ dateFrom, dateTo, days }) => ({
  from: dateFrom ?? null,
  to: dateTo ?? null,
  days: days ?? null,
});

const jumlahNominal = (count, amount) => ({ jumlah: count, nominal: amount });

const toRincian = (line, unmatched) =>
  unmatched
    ? {
        idSku: line.skuId || null,
        sellerSku: null,
        namaProduk: line.productName || null,
        namaSku: line.skuName || null,
        jumlah: Number(line.qty) || 0,
        nilaiBersih: null,
        estimasiNominal: Number(line.estSettlement) || 0,
      }
    : {
        idSku: line.skuId || null,
        sellerSku: line.sellerSku || null,
        namaProduk: null,
        namaSku: null,
        jumlah: Number(line.qty) || 0,
        nilaiBersih: Number(line.net) || 0,
        estimasiNominal: null,
      };

const toPiutang = (item) => ({
  idPesanan: item.orderId,
  tanggalPesanan: item.orderDate,
  status: item.status,
  substatus: item.substatus,
  kategori: item.category,
  jenisBatalRetur: item.cancelType,
  waktuDikirim: item.shippedTime,
  waktuDiterima: item.deliveredTime,
  metodePembayaran: item.paymentMethod,
  jasaKirim: item.shippingProvider,
  estimasiPenyelesaian: item.estSettlementDate,
  alasan: item.reason,
  nominal: item.nominal,
  adaDiStatusPembayaran: item.hasUnsettledRecord,
  unmatched: item.isUnmatched,
  melewatiEstimasi: item.isOverdue,
  statusTidakSesuai: item.statusMismatch,
  umurHari: item.agingDays,
  dasarUmur: item.agingBasis,
  kelompokUmur: item.agingBucket,
  rincian: item.skuLines.map((line) => toRincian(line, item.isUnmatched)),
});

export async function getReceivables(req, res) {
  const query = req.validated.query;
  const snapshots = await fundsRepository.findSnapshots();
  const latest = snapshots[snapshots.length - 1] || null;

  const [orders, unsettledRows, settledIds] = await Promise.all([
    fundsRepository.findReceivableOrderLines(latest?.id ?? null),
    latest ? fundsRepository.findUnsettledRows(latest.id) : [],
    fundsRepository.findSettledOrderIds(),
  ]);
  const unsettled = unsettledRows.map(({ estSettlementRaw, ...row }) => ({
    ...row,
    estSettlementDate: parseIsoDate(estSettlementRaw),
  }));

  const calc = calculateReceivables({
    orders,
    unsettled,
    earnings: settledIds.map((orderId) => ({ orderId, settlement: 1 })),
    unsettledAt: latest?.downloadedAt ?? null,
    unsettledSnapshots: snapshots,
    ...kalkulatorPeriode(query),
  });
  const k = calc.kpis;

  sendSuccess(res, {
    periode: periodeDari(query),
    snapshot: latest
      ? {
          waktuPengunduhan: latest.downloadedAt,
          namaFile: latest.fileName,
          totalEstimasi: k.snapshotUnsettledTotal,
        }
      : null,
    ringkasan: {
      totalPiutang: k.totalReceivables,
      jumlahPesanan: k.receivablesOrderCount,
      perluDikirim: jumlahNominal(k.toShipCount, k.toShipAmount),
      sedangTransit: jumlahNominal(k.inTransitCount, k.inTransitAmount),
      terkirimMenunggu: jumlahNominal(k.deliveredWaitingCount, k.deliveredWaitingAmount),
      melewatiEstimasi: jumlahNominal(k.overdueCount, k.overdueAmount),
      belumDirekonsiliasi: k.unreconciledCount,
      unmatched: k.unmatchedCount,
      jumlahRetur: k.returnsCount,
      statusDominan: k.dominantStatusName,
    },
    komposisiStatus: calc.statusComposition.map((s) => ({
      nama: s.name,
      jumlah: s.count,
      nominal: s.amount,
      warna: s.color,
    })),
    distribusiUmur: calc.agingDistribution.map((a) => ({ nama: a.name, jumlah: a.count, nominal: a.amount })),
    trenSnapshot: calc.snapshotTrend.map((s) => ({
      label: s.label,
      waktuPengunduhan: s.downloadedAt ?? null,
      nominal: s.amount,
      jumlahPesanan: s.orderCount,
    })),
    piutang: calc.items.map(toPiutang),
    retur: calc.returns.map((r) => ({
      idPesanan: r.orderId,
      tanggalPesanan: r.orderDate,
      status: r.status,
      jenisBatalRetur: r.cancelType || "-",
      keterangan: r.reason,
      nominalSnapshot: r.estSettlement || 0,
      statusTidakSesuai: Boolean(r.statusMismatch),
    })),
  });
}

export async function getWithdrawals(req, res) {
  const query = req.validated.query;
  const [withdrawals, summary] = await Promise.all([
    fundsRepository.findWithdrawals(),
    fundsRepository.findLatestEarningsSummary(),
  ]);
  const calc = calculateWithdrawals({
    withdrawals,
    feeSummary: summary,
    ...kalkulatorPeriode(query),
  });
  const k = calc.kpis;

  sendSuccess(res, {
    periode: periodeDari(query),
    ringkasan: {
      totalEarnings: k.totalEarnings,
      totalWithdrawal: k.totalWithdrawal,
      netMovement: k.netMovement,
      jumlahEarnings: k.earningsCount,
      earningsBerhasil: k.realizedEarningsCount,
      jumlahWithdrawal: k.withdrawalCount,
      withdrawalBerhasil: k.realizedWithdrawalCount,
      pendingAtauBermasalah: k.pendingOrIssueCount,
      totalTransaksi: k.totalTransactions,
    },
    laporanPendapatan:
      k.laporanSettlementTotal === null
        ? null
        : {
            jumlahPenyelesaian: k.laporanSettlementTotal,
            periodeMulai: summary[0].periodFrom,
            periodeSelesai: summary[0].periodTo,
          },
    harian: calc.dailySeries.map((d) => ({
      tanggal: d.date,
      earnings: d.earnings,
      withdrawal: d.withdrawal,
      net: d.net,
      kumulatif: d.cumulative,
    })),
    // Nomor rekening tidak dikirim utuh; client hanya menampilkan versi tersamar.
    transaksi: calc.items.map((t) => ({
      idReferensi: t.id,
      jenis: t.type,
      tanggalPermintaan: t.requestDate,
      waktuPermintaan: t.requestDateTime,
      tanggalBerhasil: t.successDate,
      waktuBerhasil: t.successDateTime,
      tanggalEfektif: t.effectiveDate,
      nominal: t.amount,
      status: t.status,
      berhasil: t.isRealized,
      rekeningBank: maskBankAccount(t.bankAccount),
    })),
  });
}

export async function getAdInvoices(req, res) {
  const { dateFrom, dateTo } = req.validated.query;
  const [invoices, productReport] = await Promise.all([
    fundsRepository.findAdInvoices(),
    fundsRepository.findLatestProductReport(),
  ]);
  const calc = calculateAdvertising({ invoices, productReport, from: dateFrom, to: dateTo });
  const c = calc.coverage;

  sendSuccess(res, {
    cakupan: {
      invoiceDari: c.invoiceFrom,
      invoiceSampai: c.invoiceTo,
      jumlahInvoice: c.invoiceCount,
      jumlahHariInvoice: c.invoiceDays,
      totalInvoice: c.invoiceTotal,
      productListDari: c.productFrom,
      productListSampai: c.productTo,
      jumlahHariProductList: c.productDays,
      irisanDari: c.alignedFrom,
      irisanSampai: c.alignedTo,
      samaPersis: c.exact,
      status: c.status,
    },
    periode: { dari: calc.period.from, sampai: calc.period.to },
    ringkasan: {
      denganPajak: calc.totals.withTax,
      tanpaPajak: calc.totals.noTax,
      pajak: calc.totals.tax,
      belumDibayar: calc.totals.unpaid,
      jumlahInvoice: calc.items.length,
    },
    harian: calc.daily.map((d) => ({ tanggal: d.date, biaya: d.spend })),
    invoice: calc.items.map((i) => ({
      noInvoice: i.invoiceNo,
      tanggal: i.date,
      namaAkun: i.accountName,
      tanpaPajak: i.amountNoTax,
      pajak: i.tax,
      denganPajak: i.amountWithTax,
      statusInvoice: i.status,
      statusPembayaran: i.paymentStatus,
      sisaTagihan: i.unpaid,
    })),
    opsiStatusInvoice: calc.statusOptions,
    opsiStatusPembayaran: calc.paymentStatusOptions,
  });
}
