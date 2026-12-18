// Centralized TikTok Receivables (Piutang TikTok) calculator
// Mengikuti aturan bisnis GUPALA BUSINESS HUB & DataContext tanpa data dummy.
// Salinan aturan ini dipakai API: batik-gupala-api/src/lib/funds/receivables.js. Ubah keduanya sekaligus.

const DAY_MS = 86400000;

export function parseIsoDate(value) {
  if (!value) {
    return null;
  }
  const s = String(value).trim();
  let m = s.match(/^(\d{4})[/-](\d{2})[/-](\d{2})/);
  if (m) {
    return `${m[1]}-${m[2]}-${m[3]}`;
  }
  m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  if (m) {
    return `${m[3]}-${m[2]}-${m[1]}`;
  }
  return null;
}

function toUtcMs(iso) {
  if (!iso) {
    return null;
  }
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) {
    return null;
  }
  return Date.UTC(y, m - 1, d);
}

export function addDaysIso(iso, days) {
  const ms = toUtcMs(iso);
  if (ms === null) {
    return null;
  }
  return new Date(ms + days * DAY_MS).toISOString().slice(0, 10);
}

function diffDays(fromIso, toIso) {
  const a = toUtcMs(fromIso);
  const b = toUtcMs(toIso);
  if (a === null || b === null) {
    return null;
  }
  return Math.max(0, Math.round((b - a) / DAY_MS));
}

function todayJakartaIso() {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date());
    const pick = (type) => parts.find((p) => p.type === type)?.value;
    return `${pick('year')}-${pick('month')}-${pick('day')}`;
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

function normalizeText(v) {
  return String(v ?? '')
    .trim()
    .toLowerCase();
}

function isReturnType(cancelType) {
  const c = normalizeText(cancelType);
  return (
    c.includes('return') ||
    c.includes('retur') ||
    c.includes('refund') ||
    c.includes('pengembalian')
  );
}

function isCancelType(cancelType) {
  const c = normalizeText(cancelType);
  return c.includes('cancel') || c.includes('batal');
}

function getAgingBucket(days) {
  if (days === null || days === undefined) {
    return '0–1 hari';
  }
  if (days <= 1) {
    return '0–1 hari';
  }
  if (days <= 3) {
    return '2–3 hari';
  }
  return '> 3 hari';
}

export function calculateReceivables({
  orders = [],
  unsettled = [],
  earnings = [],
  unsettledAt = null,
  unsettledSnapshots = [],
  from = null,
  to = null,
  days = null,
}) {
  const refDate = parseIsoDate(unsettledAt) || todayJakartaIso();

  // 1. Kelompokkan Semua Pesanan berdasarkan Order ID
  const orderMap = new Map();
  orders.forEach((line) => {
    if (!line.orderId) {
      return;
    }
    if (!orderMap.has(line.orderId)) {
      orderMap.set(line.orderId, {
        orderId: line.orderId,
        orderDate: line.date || null,
        status: line.status || '',
        substatus: line.substatus || '',
        cancelType: line.cancelType || null,
        shippedTime: line.shippedTime || null,
        deliveredTime: line.deliveredTime || null,
        paidTime: line.paidTime || null,
        rtsTime: line.rtsTime || null,
        cancelledTime: line.cancelledTime || null,
        paymentMethod: line.payment || '-',
        shippingProvider: line.courier || '-',
        orderAmount: Number(line.orderAmount) || 0,
        skuNetTotal: 0,
        skuLines: [],
      });
    }
    const o = orderMap.get(line.orderId);
    o.skuLines.push(line);
    o.skuNetTotal += Number(line.net) || 0;
    if (!o.substatus && line.substatus) {
      o.substatus = line.substatus;
    }
    if (!o.shippedTime && line.shippedTime) {
      o.shippedTime = line.shippedTime;
    }
    if (!o.deliveredTime && line.deliveredTime) {
      o.deliveredTime = line.deliveredTime;
    }
    if (!o.cancelType && line.cancelType) {
      o.cancelType = line.cancelType;
    }
    if (!o.orderAmount && line.orderAmount) {
      o.orderAmount = Number(line.orderAmount) || 0;
    }
  });

  // 2. Kelompokkan Status Pembayaran (unsettled) berdasarkan Order ID (jumlahkan seluruh baris SKU)
  const unsettledMap = new Map();
  let snapshotUnsettledTotal = 0;
  unsettled.forEach((row) => {
    const key = row.relatedOrderId || row.orderId || row.transactionId;
    const est = Number(row.estSettlement) || 0;
    snapshotUnsettledTotal += est;
    if (!key) {
      return;
    }
    if (!unsettledMap.has(key)) {
      unsettledMap.set(key, {
        orderId: key,
        estSettlement: 0,
        estFee: 0,
        estSettlementDate: row.estSettlementDate || null,
        reason: row.reason || 'Menunggu',
        orderDate: row.orderDate || null,
        shippedTime: row.shippedTime || null,
        deliveredTime: row.deliveredTime || null,
        rows: [],
      });
    }
    const u = unsettledMap.get(key);
    u.estSettlement += est;
    u.estFee += Number(row.estFee) || 0;
    if (!u.estSettlementDate && row.estSettlementDate) {
      u.estSettlementDate = row.estSettlementDate;
    }
    if (row.reason && u.reason === 'Menunggu') {
      u.reason = row.reason;
    }
    u.rows.push(row);
  });

  // 3. Index Order ID yang sudah tercatat pada file Pendapatan (earnings)
  const earningsSet = new Set(
    earnings.filter((e) => (Number(e.settlement) || 0) > 0).map((e) => e.orderId),
  );

  const items = [];
  const returns = [];
  const matchedOrderIds = new Set();

  // 4. Evaluasi aturan bisnis piutang untuk setiap Order ID
  orderMap.forEach((order) => {
    const statusNorm = normalizeText(order.status);
    const subNorm = normalizeText(order.substatus);
    const u = unsettledMap.get(order.orderId) || null;
    if (u) {
      matchedOrderIds.add(order.orderId);
    }

    const hasReturn = isReturnType(order.cancelType);
    const hasCancel = isCancelType(order.cancelType);
    const statusMismatch =
      (hasReturn || hasCancel) &&
      (statusNorm === 'selesai' ||
        statusNorm === 'dikirim' ||
        statusNorm === 'perlu dikirim');

    if (hasReturn) {
      returns.push({
        ...order,
        estSettlement: u ? u.estSettlement : 0,
        reason: u ? u.reason : 'Retur / Pengembalian Dana',
        statusMismatch,
      });
      return;
    }

    if (
      statusNorm === 'dibatalkan' ||
      hasCancel ||
      statusNorm === 'belum dibayar' ||
      statusNorm === 'selesai'
    ) {
      return;
    }

    let category = null;
    let isOverdue = false;
    let estSettlementDate = u?.estSettlementDate || null;

    if (statusNorm === 'perlu dikirim') {
      // Semua substatus Perlu Dikirim (Menunggu Pengiriman, Menunggu Pengambilan, dll.) masuk piutang
      category = 'Perlu Dikirim';
    } else if (statusNorm === 'dikirim') {
      const delivered = order.deliveredTime || u?.deliveredTime || null;
      const isDeliveredSub = subNorm.includes('terkirim') || Boolean(delivered);
      if (!isDeliveredSub) {
        category = 'Sedang Transit';
      } else {
        const fallbackDate = delivered ? addDaysIso(delivered, 3) : null;
        estSettlementDate = estSettlementDate || fallbackDate;
        const hasPositiveUnsettled = Boolean(u && u.estSettlement > 0);
        const pastEstimate = Boolean(estSettlementDate && refDate > estSettlementDate);

        if (hasPositiveUnsettled) {
          category = 'Terkirim, Menunggu Penyelesaian';
          isOverdue = pastEstimate;
        } else if (!earningsSet.has(order.orderId) && !pastEstimate) {
          category = 'Terkirim, Menunggu Penyelesaian';
        } else {
          // Melewati estimasi dan tidak ada saldo tertunggak di snapshot -> estimasi sudah masuk kas TikTok
          return;
        }
      }
    } else if (u && u.estSettlement > 0) {
      category = 'Perlu Dikirim';
    } else {
      return;
    }

    const deliveredTime = order.deliveredTime || u?.deliveredTime || null;
    const shippedTime = order.shippedTime || u?.shippedTime || null;
    let agingDays = null;
    let agingBasis = 'Sejak Dipesan';

    if (deliveredTime) {
      agingDays = diffDays(deliveredTime, refDate);
      agingBasis = 'Sejak Terkirim';
    } else if (shippedTime) {
      agingDays = diffDays(shippedTime, refDate);
      agingBasis = 'Sejak Dikirim';
    } else if (order.orderDate) {
      agingDays = diffDays(order.orderDate, refDate);
      agingBasis = 'Sejak Dipesan';
    }

    const agingBucket = getAgingBucket(agingDays);
    const hasUnsettledRecord = Boolean(u);
    const nominal = hasUnsettledRecord ? u.estSettlement : null;

    items.push({
      id: order.orderId,
      orderId: order.orderId,
      orderDate: order.orderDate || u?.orderDate || null,
      status: order.status,
      substatus: order.substatus || '-',
      category,
      cancelType: order.cancelType || '-',
      shippedTime,
      deliveredTime,
      paymentMethod: order.paymentMethod || '-',
      shippingProvider: order.shippingProvider || '-',
      estSettlementDate,
      reason:
        u?.reason || (hasUnsettledRecord ? 'Menunggu' : 'Nominal belum direkonsiliasi'),
      nominal,
      estFee: u ? u.estFee : 0,
      hasUnsettledRecord,
      isUnmatched: false,
      isOverdue,
      statusMismatch,
      agingDays,
      agingBasis,
      agingBucket,
      skuCount: order.skuLines.length,
      skuLines: order.skuLines,
    });
  });

  // 5. Tambahkan baris Status Pembayaran yang tidak punya pasangan di Semua Pesanan (Unmatched)
  unsettledMap.forEach((u, orderId) => {
    if (matchedOrderIds.has(orderId)) {
      return;
    }
    const pastEstimate = Boolean(u.estSettlementDate && refDate > u.estSettlementDate);
    let agingDays = null;
    let agingBasis = 'Sejak Dipesan';
    if (u.deliveredTime) {
      agingDays = diffDays(u.deliveredTime, refDate);
      agingBasis = 'Sejak Terkirim';
    } else if (u.shippedTime) {
      agingDays = diffDays(u.shippedTime, refDate);
      agingBasis = 'Sejak Dikirim';
    } else if (u.orderDate) {
      agingDays = diffDays(u.orderDate, refDate);
    }

    items.push({
      id: orderId,
      orderId,
      orderDate: u.orderDate || null,
      status: 'Unmatched',
      substatus: 'Tidak ada di Semua Pesanan',
      category: u.deliveredTime
        ? 'Terkirim, Menunggu Penyelesaian'
        : u.shippedTime
          ? 'Sedang Transit'
          : 'Perlu Dikirim',
      cancelType: '-',
      shippedTime: u.shippedTime || null,
      deliveredTime: u.deliveredTime || null,
      paymentMethod: '-',
      shippingProvider: '-',
      estSettlementDate: u.estSettlementDate || null,
      reason: u.reason || 'Menunggu',
      nominal: u.estSettlement,
      estFee: u.estFee,
      hasUnsettledRecord: true,
      isUnmatched: true,
      isOverdue: pastEstimate && u.estSettlement > 0,
      statusMismatch: false,
      agingDays,
      agingBasis,
      agingBucket: getAgingBucket(agingDays),
      skuCount: u.rows.length,
      skuLines: u.rows,
    });
  });

  // Sort default: nominal terbesar lalu tanggal terbaru
  const matchesPeriod = (dateIso) => {
    if (Array.isArray(days) && days.length > 0) {
      return Boolean(dateIso && days.includes(dateIso));
    }
    if (!from && !to) {
      return true;
    }
    if (!dateIso) {
      return false;
    }
    if (from && dateIso < from) {
      return false;
    }
    if (to && dateIso > to) {
      return false;
    }
    return true;
  };

  const filteredItems = items
    .filter((item) => matchesPeriod(item.orderDate))
    .sort((a, b) => (b.nominal ?? -1) - (a.nominal ?? -1));
  const filteredReturns = returns.filter((item) => matchesPeriod(item.orderDate));

  // 6. Hitung KPI, Komposisi Status, dan Aging
  const totalReceivables = filteredItems.reduce((s, item) => s + (item.nominal ?? 0), 0);
  const toShipItems = filteredItems.filter((i) => i.category === 'Perlu Dikirim');
  const inTransitItems = filteredItems.filter((i) => i.category === 'Sedang Transit');
  const deliveredWaitingItems = filteredItems.filter(
    (i) => i.category === 'Terkirim, Menunggu Penyelesaian',
  );
  const overdueItems = filteredItems.filter((i) => i.isOverdue);

  const statusGroups = [
    {
      name: 'Perlu Dikirim',
      count: toShipItems.length,
      amount: toShipItems.reduce((s, i) => s + (i.nominal ?? 0), 0),
      color: '#E09F1F',
    },
    {
      name: 'Sedang Transit',
      count: inTransitItems.length,
      amount: inTransitItems.reduce((s, i) => s + (i.nominal ?? 0), 0),
      color: '#2563EB',
    },
    {
      name: 'Terkirim, Menunggu',
      count: deliveredWaitingItems.length,
      amount: deliveredWaitingItems.reduce((s, i) => s + (i.nominal ?? 0), 0),
      color: '#885134',
    },
  ];

  const agingBuckets = ['0–1 hari', '2–3 hari', '> 3 hari'].map((bucket) => {
    const matched = filteredItems.filter((i) => i.agingBucket === bucket);
    return {
      name: bucket,
      count: matched.length,
      amount: matched.reduce((s, i) => s + (i.nominal ?? 0), 0),
    };
  });

  const dominantStatus = [...statusGroups].sort((a, b) => b.count - a.count)[0];

  const snapshotTrend = (unsettledSnapshots || []).map((snap) => ({
    label: snap.downloadedAt ? String(snap.downloadedAt).slice(0, 10) : snap.fileName,
    downloadedAt: snap.downloadedAt,
    amount: Math.round(snap.totalAmount || 0),
    orderCount: snap.orderCount || 0,
  }));

  return {
    kpis: {
      totalReceivables,
      receivablesOrderCount: filteredItems.length,
      toShipCount: toShipItems.length,
      toShipAmount: toShipItems.reduce((s, i) => s + (i.nominal ?? 0), 0),
      inTransitCount: inTransitItems.length,
      inTransitAmount: inTransitItems.reduce((s, i) => s + (i.nominal ?? 0), 0),
      deliveredWaitingCount: deliveredWaitingItems.length,
      deliveredWaitingAmount: deliveredWaitingItems.reduce(
        (s, i) => s + (i.nominal ?? 0),
        0,
      ),
      overdueCount: overdueItems.length,
      overdueAmount: overdueItems.reduce((s, i) => s + (i.nominal ?? 0), 0),
      unreconciledCount: filteredItems.filter((i) => !i.hasUnsettledRecord).length,
      unmatchedCount: filteredItems.filter((i) => i.isUnmatched).length,
      returnsCount: filteredReturns.length,
      snapshotUnsettledTotal,
      snapshotAt: unsettledAt,
      dominantStatusName: dominantStatus?.count > 0 ? dominantStatus.name : '-',
    },
    items: filteredItems,
    returns: filteredReturns,
    statusComposition: statusGroups,
    agingDistribution: agingBuckets,
    snapshotTrend,
  };
}
