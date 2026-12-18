import { calculateReceivables, parseIsoDate } from "../lib/funds/receivables.js";
import * as fundsRepository from "../repositories/funds.repository.js";

/**
 * Hitung piutang TikTok untuk satu periode dari snapshot Status Pembayaran terbaru.
 * Dipakai tab Piutang (Dana TikTok) dan baris Piutang Usaha di Laporan Keuangan.
 */
export async function computeReceivables({ from = null, to = null, days = null } = {}) {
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
    from,
    to,
    days,
  });
  return { calc, latest, snapshots };
}
