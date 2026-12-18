import { sendSuccess } from "../lib/response.js";
import {
  attachFees,
  buildFinancialReport,
  buildOrderFees,
  campaignsSpend,
  marketingTotals,
} from "../lib/reports/financial.js";
import * as fundsRepository from "../repositories/funds.repository.js";
import * as reportsRepository from "../repositories/reports.repository.js";
import { computeReceivables } from "../services/receivables.service.js";

// Laporan Keuangan (cetak). Perhitungan memakai kalkulator yang sama dengan client; di sini hanya
// memuat data dan mengubah hasilnya ke kunci bahasa Indonesia.

const jumlahPersen = (nilai, persen) => ({ nilai, persen });

export async function getFinancialReport(req, res) {
  const { dateFrom, dateTo, days } = req.validated.query;
  const bounds = await reportsRepository.findOrderBounds();

  // Sama dengan client: tanpa periode, laporan memakai rentang seluruh pesanan.
  const from = dateFrom ?? bounds.min ?? null;
  const to = dateTo ?? bounds.max ?? null;
  const periode = { from, to, days: days ?? null };

  const [rawLines, snapshots, feeSummary, invoices, campaigns, categories, hasEarnings, header] =
    await Promise.all([
      reportsRepository.findReportOrderLines(periode),
      fundsRepository.findSnapshots(),
      reportsRepository.findLatestFeeSummary(),
      fundsRepository.findAdInvoices(),
      reportsRepository.findCampaigns(),
      reportsRepository.findCategories(),
      reportsRepository.hasEarningRecords(),
      reportsRepository.findReportHeader(),
    ]);

  const latest = snapshots[snapshots.length - 1] || null;
  const orderIds = [...new Set(rawLines.map((l) => l.orderId))];
  const [earnings, unsettled, receivables] = await Promise.all([
    reportsRepository.findEarningRecords(orderIds),
    reportsRepository.findUnsettledFeeRecords(latest?.id ?? null, orderIds),
    computeReceivables(periode),
  ]);

  const lines = attachFees(rawLines, buildOrderFees(rawLines, earnings, unsettled));
  const productMap = Object.fromEntries(
    rawLines.filter((l) => l.sellerSku).map((l) => [l.sellerSku, { hpp: l.hpp }]),
  );
  const marketing = marketingTotals(invoices, from, to, periode.days);

  const r = buildFinancialReport({
    lines,
    feeSummary,
    productMap,
    marketing,
    campaignsSpend: from ? campaignsSpend({ marketing, campaigns, ...periode }) : 0,
    receivables: receivables.calc.kpis.totalReceivables,
    earnings,
    hasEarnings,
    unsettled,
    productCategories: categories,
  });

  const s = r.sales;
  sendSuccess(res, {
    periode: { dari: from, sampai: to, tanggal: periode.days },
    rentangData: { min: bounds.min ?? null, max: bounds.max ?? null },
    namaBisnis: header.businessName ?? null,
    pembaruanData: header.updatedAt ?? null,
    pesanan: {
      total: r.orders.total,
      selesai: r.orders.completed,
      dikirim: r.orders.shipped,
      dibatalkan: r.orders.cancelled,
      returRefund: r.orders.returned,
      perStatus: r.orders.statuses.map((st) => ({ nama: st.name, jumlah: st.count })),
    },
    penjualan: {
      subtotalSebelumDiskon: s.gross,
      diskonPenjual: s.sellerDiscount,
      setelahDiskonPenjual: s.afterSellerDiscount,
      dibatalkan: {
        subtotalSebelumDiskon: s.cancelledGross,
        diskonPenjual: s.cancelledDiscount,
        setelahDiskonPenjual: s.cancelledNet,
      },
      returRefund: {
        subtotalSebelumDiskon: s.returnGross,
        diskonPenjual: s.returnDiscount,
        setelahDiskonPenjual: s.returnNet,
        jumlahUnitRetur: s.returnQty,
      },
      omzet: r.omzet,
    },
    biayaPlatform: {
      rinci: r.fees.hasDetail,
      sumber: r.fees.hasDetail ? r.fees.source : "alokasi",
      komponen: r.fees.components.map((c) => ({ label: c.label, nilai: c.value })),
      total: r.fees.total,
      alokasiPesanan: r.periodFees,
      pesananEstimasi: r.estimatedFeeOrders,
    },
    revenue: jumlahPersen(r.revenue, r.revenuePct),
    hpp: {
      perKategori: r.hpp.byType.map((t) => ({ kode: t.code, label: t.label, unit: t.units, total: t.total })),
      total: r.hpp.total,
      persen: r.hppPct,
      skuTanpaHpp: r.hpp.missing.length,
    },
    labaKotor: { nilai: r.grossProfit, margin: r.grossMargin },
    marketing: {
      sumber: r.marketing.source,
      rincian: r.marketing.rows.map((row) => ({ label: row.label, nilai: row.value, persen: row.pct })),
      total: r.marketing.total,
      persen: r.marketingPct,
    },
    labaBersih: { nilai: r.netProfit, margin: r.netMargin },
    rekonsiliasi: {
      piutang: jumlahPersen(r.receivables, r.receivablesPct),
      pencairan: {
        nilai: r.settlements.total,
        persen: r.settlementsPct,
        adaData: r.settlements.hasData,
        pesananTercakup: r.settlements.coveredOrders,
      },
    },
  });
}
