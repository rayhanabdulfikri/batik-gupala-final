// Centralized TikTok Earnings & Withdrawal (Penarikan & Settlement) calculator
// Mengikuti aturan bisnis GUPALA BUSINESS HUB & DataContext tanpa data dummy.
// Salinan aturan ini dipakai API: batik-gupala-api/src/lib/funds/withdrawals.js. Ubah keduanya sekaligus.

const SUCCESS_STATUSES = new Set([
  'selesai',
  'berhasil',
  'success',
  'succeeded',
  'completed',
  'paid',
  'transferred',
]);

export function maskBankAccount(account) {
  const raw = String(account ?? '').trim();
  if (!raw || raw === '-') {
    return '-';
  }
  const digits = raw.replace(/\D/g, '');
  if (digits.length < 4) {
    return raw;
  }
  const prefix = raw.replace(/[0-9*\-\s]+$/, '').trim();
  const last4 = digits.slice(-4);
  return prefix ? `${prefix} ****${last4}` : `****${last4}`;
}

function normalizeType(type) {
  const t = String(type ?? '')
    .trim()
    .toLowerCase();
  if (t.includes('earning') || t.includes('pendapatan')) {
    return 'Earnings';
  }
  if (t.includes('withdrawal') || t.includes('penarikan')) {
    return 'Withdrawal';
  }
  return type || 'Withdrawal';
}

export function isWithdrawalSuccess(row) {
  const s = String(row?.status ?? '')
    .trim()
    .toLowerCase();
  const hasSuccessStatus = SUCCESS_STATUSES.has(s);
  const hasSuccessDate = Boolean(row?.successDate || row?.successDateTime);
  if (row?.successDate !== undefined) {
    return hasSuccessStatus && hasSuccessDate;
  }
  return hasSuccessStatus;
}

export function calculateWithdrawals({
  withdrawals = [],
  feeSummary = [],
  from = null,
  to = null,
  days = null,
}) {
  // 1. Deduplikasi berdasarkan ID referensi sebagai unique identifier
  const dedupMap = new Map();
  withdrawals.forEach((row) => {
    if (!row || !row.id) {
      return;
    }
    const kind = normalizeType(
      row.type || (Number(row.amount) >= 0 ? 'Earnings' : 'Withdrawal'),
    );
    const realized = isWithdrawalSuccess(row);
    const effectiveDate = realized
      ? row.successDate || row.date || null
      : row.requestDate || row.date || null;

    dedupMap.set(row.id, {
      id: row.id,
      type: kind,
      requestDate: row.requestDate || row.date || null,
      requestDateTime: row.requestDateTime || row.requestDate || row.date || null,
      successDate: row.successDate || (realized ? row.date || null : null),
      successDateTime: row.successDateTime || row.successDate || null,
      effectiveDate,
      amount: Number(row.amount) || 0,
      absAmount: Math.abs(Number(row.amount) || 0),
      status: row.status || '-',
      isRealized: realized,
      bankAccount: row.bankAccount || '-',
      maskedBank: maskBankAccount(row.bankAccount),
    });
  });

  const allItems = [...dedupMap.values()];

  // 2. Filter berdasarkan periode (gunakan successDate untuk transaksi berhasil, requestDate untuk pending)
  const inPeriod = allItems.filter((item) => {
    const d = item.effectiveDate;
    if (Array.isArray(days) && days.length > 0) {
      return Boolean(d && days.includes(d));
    }
    if (!from && !to) {
      return true;
    }
    if (!d) {
      return false;
    }
    if (from && d < from) {
      return false;
    }
    if (to && d > to) {
      return false;
    }
    return true;
  });

  inPeriod.sort(
    (a, b) =>
      (b.effectiveDate || '').localeCompare(a.effectiveDate || '') ||
      b.id.localeCompare(a.id),
  );

  // 3. Pisahkan Earnings vs Withdrawal dan hitung realisasi (hanya transaksi berhasil)
  const earningsItems = inPeriod.filter((i) => i.type === 'Earnings');
  const withdrawalItems = inPeriod.filter((i) => i.type === 'Withdrawal');

  const realizedEarnings = earningsItems.filter((i) => i.isRealized);
  const realizedWithdrawals = withdrawalItems.filter((i) => i.isRealized);
  const pendingOrIssue = inPeriod.filter((i) => !i.isRealized);

  const totalEarnings = realizedEarnings.reduce((s, i) => s + i.amount, 0);
  const rawWithdrawalSum = realizedWithdrawals.reduce((s, i) => s + i.amount, 0);
  const totalWithdrawal = Math.abs(rawWithdrawalSum);
  // Net Movement = Earnings + Withdrawal bertanda negatif (= totalEarnings - totalWithdrawal)
  const netMovement =
    totalEarnings + (rawWithdrawalSum <= 0 ? rawWithdrawalSum : -rawWithdrawalSum);

  const latestEarnings = realizedEarnings[0] || earningsItems[0] || null;
  const latestWithdrawal = realizedWithdrawals[0] || withdrawalItems[0] || null;

  // 4. Rekonsiliasi dengan sheet Laporan!F6 (Jumlah penyelesaian pembayaran)
  const laporanSettlementRow = (feeSummary || []).find(
    (row) =>
      String(row.label ?? '')
        .trim()
        .toLowerCase() === 'jumlah penyelesaian pembayaran',
  );
  const laporanSettlementTotal = laporanSettlementRow
    ? Number(laporanSettlementRow.value) || 0
    : null;

  // 5. Bangun seri grafik harian berdasarkan tanggal berhasil (realisasi)
  const dailyMap = new Map();
  const ensureDay = (date) => {
    if (!dailyMap.has(date)) {
      dailyMap.set(date, { date, earnings: 0, withdrawal: 0, net: 0 });
    }
    return dailyMap.get(date);
  };

  realizedEarnings.forEach((item) => {
    if (!item.successDate) {
      return;
    }
    const d = ensureDay(item.successDate);
    d.earnings += item.amount;
    d.net += item.amount;
  });

  realizedWithdrawals.forEach((item) => {
    if (!item.successDate) {
      return;
    }
    const d = ensureDay(item.successDate);
    d.withdrawal += Math.abs(item.amount);
    d.net += item.amount <= 0 ? item.amount : -item.amount;
  });

  let cumulative = 0;
  const dailySeries = [...dailyMap.values()]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((d) => {
      cumulative += d.net;
      return {
        date: d.date,
        label: d.date.slice(5),
        earnings: Math.round(d.earnings),
        withdrawal: Math.round(d.withdrawal),
        net: Math.round(d.net),
        cumulative: Math.round(cumulative),
      };
    });

  return {
    kpis: {
      totalEarnings,
      totalWithdrawal,
      netMovement,
      earningsCount: earningsItems.length,
      realizedEarningsCount: realizedEarnings.length,
      withdrawalCount: withdrawalItems.length,
      realizedWithdrawalCount: realizedWithdrawals.length,
      pendingOrIssueCount: pendingOrIssue.length,
      totalTransactions: inPeriod.length,
      latestEarnings,
      latestWithdrawal,
      laporanSettlementTotal,
    },
    items: inPeriod,
    allItems,
    dailySeries,
  };
}
