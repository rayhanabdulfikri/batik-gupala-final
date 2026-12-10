import { applySimulatedImport } from '../dummy/simulatedImport.js';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { loadStored, saveStored, clearStored } from '../utils/local-data.js';
import { dataBounds } from '../utils/metrics.js';
import { resolveRange } from '../utils/dateRange.js';
import { formatDateTime, uid } from '../utils/format.js';
import { KIND_LABEL, ROLES } from '../utils/constants.js';

const DataContext = createContext(null);
export const useData = () => useContext(DataContext);

const MAX_LOG_ITEMS = 30;

/*
 * Akun awal untuk login tanpa Back-End.
 * Ganti dengan autentikasi server (hash kata sandi + JWT) saat Back-End siap.
 */
const initialUsers = [
  {
    id: 'usr-2',
    name: 'Sasongko Bagaskoro',
    email: 'executive@gupala.id',
    password: 'gupala123',
    role: 'Executive',
    status: 'Aktif',
    isProtected: true,
    avatar: null,
    lastLogin: null,
  },
];

const removedDefaultUserIds = new Set(['usr-1', 'usr-3', 'usr-4']);

const emptyBusinessData = {
  orders: [],
  earnings: [],
  feeSummary: [],
  withdrawals: [],
  unsettled: [],
  unsettledAt: null,
  unsettledSnapshots: [],
  products: [],
  productListReports: [],
  expenses: [],
  campaigns: [],
  importHistory: [],
};

const initialState = {
  ...emptyBusinessData,
  activity: [],
  notifications: [],
  users: initialUsers,
  profile: {
    businessName: 'Batik Gupala',
    tagline: 'Penjaga Warisan Budaya Nusantara',
    email: 'halo@batikgupala.id',
    phone: '0812-0000-0000',
    shopHandle: '@batikgupala',
  },
  prefs: { dailySummary: true, importAlert: true, lowHppAlert: true, twoFactor: true },
  budget: 15000000,
  dataSource: 'empty',
};

function addLog(state, title, detail) {
  const entry = { id: uid('log'), title, detail, time: new Date().toISOString() };
  return {
    activity: [entry, ...state.activity].slice(0, MAX_LOG_ITEMS),
    notifications: [{ ...entry, read: false }, ...state.notifications].slice(
      0,
      MAX_LOG_ITEMS,
    ),
  };
}

function upsertItem(list, item, idField) {
  const exists = list.some((row) => row[idField] === item[idField]);
  if (exists) {
    return list.map((row) =>
      row[idField] === item[idField] ? { ...row, ...item } : row,
    );
  }
  return [item, ...list];
}

function mergeOrders(state, result) {
  const orderMap = new Map(state.orders.map((order) => [order.key, order]));
  let accepted = 0;
  let duplicates = 0;
  result.lines.forEach((line) => {
    if (orderMap.has(line.key)) {
      duplicates += 1;
    } else {
      accepted += 1;
    }
    orderMap.set(line.key, line);
  });

  const knownKeys = new Set(state.products.map((product) => product.key));
  const newProducts = [];
  result.lines.forEach((line) => {
    if (knownKeys.has(line.productKey)) {
      return;
    }
    knownKeys.add(line.productKey);
    newProducts.push({
      key: line.productKey,
      name: line.productName,
      motif: line.motif,
      type: line.type,
      price: line.unitPrice,
      hpp: 0,
      hppDummy: false,
      active: true,
    });
  });

  return {
    changes: {
      orders: [...orderMap.values()],
      products: [...state.products, ...newProducts],
    },
    report: { accepted, duplicates },
  };
}

function mergeEarnings(state, result) {
  const earningMap = new Map(
    state.earnings.map((row) => [`${row.orderId}|${row.type}`, row]),
  );
  let accepted = 0;
  let duplicates = 0;
  result.records.forEach((record) => {
    const key = `${record.orderId}|${record.type}`;
    if (earningMap.has(key)) {
      duplicates += 1;
    } else {
      accepted += 1;
    }
    earningMap.set(key, record);
  });
  const withdrawalMap = new Map(state.withdrawals.map((row) => [row.id, row]));
  result.withdrawals.forEach((row) => {
    withdrawalMap.set(row.id, row);
  });
  return {
    changes: {
      earnings: [...earningMap.values()],
      feeSummary: result.summary,
      withdrawals: [...withdrawalMap.values()],
    },
    report: { accepted, duplicates },
  };
}

function mergeUnsettled(state, result) {
  const existing = Array.isArray(state.unsettledSnapshots) ? state.unsettledSnapshots : [];
  const totalAmount = result.records.reduce((s, r) => s + (r.estSettlement || 0), 0);
  const orderCount = new Set(result.records.map((r) => r.orderId).filter(Boolean)).size;
  const snapshotKey = result.downloadedAt || result.fileName;
  const snapshotEntry = {
    id: snapshotKey,
    downloadedAt: result.downloadedAt || null,
    importedAt: new Date().toISOString(),
    fileName: result.fileName || '',
    totalAmount,
    orderCount,
    rowCount: result.records.length,
  };
  const nextSnapshots = existing.some((s) => s.id === snapshotKey)
    ? existing.map((s) => (s.id === snapshotKey ? snapshotEntry : s))
    : [...existing, snapshotEntry];
  return {
    changes: {
      unsettled: result.records,
      unsettledAt: result.downloadedAt,
      unsettledSnapshots: nextSnapshots,
    },
    report: { accepted: result.records.length, duplicates: 0 },
  };
}

function mergeProductList(state, result) {
  const existing = Array.isArray(state.productListReports) ? state.productListReports : [];
  const reportEntry = {
    reportId: result.reportId,
    sourceFileName: result.sourceFileName || result.fileName,
    sheetName: result.sheetName || 'Sheet1',
    reportingPeriod: result.reportingPeriod,
    reportStartDate: result.reportStartDate,
    reportEndDate: result.reportEndDate,
    reportDays: result.reportDays,
    importedAt: new Date().toISOString(),
    rowCount: result.products.length,
    columnCount: result.columnCount || 175,
    schemaWarning: result.schemaWarning || null,
    pctOver100Count: result.pctOver100Count || 0,
    products: result.products,
  };
  const isDuplicate = existing.some((item) => item.reportId === reportEntry.reportId);
  const nextReports = isDuplicate
    ? existing.map((item) => (item.reportId === reportEntry.reportId ? reportEntry : item))
    : [reportEntry, ...existing];
  return {
    changes: {
      productListReports: nextReports,
      productList: reportEntry,
    },
    report: {
      accepted: isDuplicate ? 0 : result.products.length,
      duplicates: isDuplicate ? result.products.length : 0,
    },
  };
}

function applyImportResult(state, result) {
  if (result.kind === 'simulated') {
    return applySimulatedImport(state, result, { addLog, uid, maxItems: MAX_LOG_ITEMS });
  }

  let merged = { changes: {}, report: { accepted: 0, duplicates: 0 } };
  if (result.kind === 'orders') {
    merged = mergeOrders(state, result);
  }
  if (result.kind === 'earnings') {
    merged = mergeEarnings(state, result);
  }
  if (result.kind === 'unsettled') {
    merged = mergeUnsettled(state, result);
  }
  if (result.kind === 'productList') {
    merged = mergeProductList(state, result);
  }

  const historyItem = {
    id: uid('imp'),
    time: new Date().toISOString(),
    kind: KIND_LABEL[result.kind],
    fileName: result.fileName,
    accepted: merged.report.accepted,
    duplicates: merged.report.duplicates,
    rejected: result.rejected.length,
    status: result.rejected.length > 0 ? 'Sebagian' : 'Selesai',
  };
  const detail = `${KIND_LABEL[result.kind]} · ${result.fileName}`;

  return {
    next: {
      ...state,
      ...merged.changes,
      dataSource: state.dataSource === 'dummy' ? 'dummy' : 'import',
      importHistory: [historyItem, ...state.importHistory].slice(0, MAX_LOG_ITEMS),
      ...addLog(state, 'Impor data selesai', detail),
    },
    report: merged.report,
  };
}

export function DataProvider({ children }) {
  const [state, setState] = useState(() => {
    const merged = {
      ...initialState,
      ...(loadStored() || {}),
    };
    const storedUsers = merged.users || initialUsers;
    const migratedUsers = storedUsers
      .filter((user) => !removedDefaultUserIds.has(user.id))
      .map((user) => ({
        ...user,
        role: ROLES.EXECUTIVE,
        ...(user.id === 'usr-2' && user.email === 'owner@gupala.id'
          ? { email: 'executive@gupala.id', isProtected: true }
          : {}),
      }));
    return {
      ...merged,
      users: migratedUsers.length > 0 ? migratedUsers : initialUsers,
    };
  });
  const [busy, setBusy] = useState(false);
  const [preset, setPreset] = useState('latestMonth');
  const [custom, setCustom] = useState({ from: '', to: '' });
  const saveTimer = useRef(null);

  useEffect(() => {
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => saveStored(state), 400);
    return () => clearTimeout(saveTimer.current);
  }, [state]);

  const bounds = useMemo(() => dataBounds(state.orders), [state.orders]);
  const range = useMemo(
    () => resolveRange(preset, bounds, custom),
    [preset, bounds, custom],
  );
  const productMap = useMemo(
    () => Object.fromEntries(state.products.map((product) => [product.key, product])),
    [state.products],
  );

  const patch = useCallback((buildChanges) => {
    setState((current) => ({ ...current, ...buildChanges(current) }));
  }, []);

  const replaceData = useCallback((payload, source, logTitle, logDetail) => {
    setState((current) => ({
      ...current,
      ...payload,
      dataSource: source,
      ...addLog(current, logTitle, logDetail),
    }));
    setPreset('latestMonth');
  }, []);

  const clearAllData = useCallback(() => {
    clearStored();
    setState((current) => ({
      ...initialState,
      users: current.users,
      profile: current.profile,
      prefs: current.prefs,
      ...addLog(
        current,
        'Data dikosongkan',
        'Seluruh data transaksi dihapus dari browser',
      ),
    }));
  }, []);

  const applyImport = useCallback((result) => {
    let report = { accepted: 0, duplicates: 0 };
    setState((current) => {
      const outcome = applyImportResult(current, result);
      report = outcome.report;
      return outcome.next;
    });
    return report;
  }, []);

  const actions = useMemo(
    () => ({
      replaceData,
      clearAllData,
      applyImport,
      deleteImportRecord: (id) =>
        patch((s) => ({
          importHistory: s.importHistory.filter((item) => item.id !== id),
        })),
      saveProduct: (product) =>
        patch((s) => ({
          products: upsertItem(s.products, { ...product, hppDummy: false }, 'key'),
        })),
      deleteProduct: (key) =>
        patch((s) => ({ products: s.products.filter((item) => item.key !== key) })),
      saveExpense: (expense) =>
        patch((s) => ({
          expenses: upsertItem(
            s.expenses,
            { ...expense, id: expense.id || uid('exp'), isDummy: false },
            'id',
          ),
        })),
      deleteExpense: (id) =>
        patch((s) => ({ expenses: s.expenses.filter((item) => item.id !== id) })),
      saveCampaign: (campaign) =>
        patch((s) => ({
          campaigns: upsertItem(
            s.campaigns,
            { ...campaign, id: campaign.id || uid('cmp'), isDummy: false },
            'id',
          ),
        })),
      deleteCampaign: (id) =>
        patch((s) => ({ campaigns: s.campaigns.filter((item) => item.id !== id) })),
      saveUser: (user) =>
        patch((s) => ({
          users: upsertItem(s.users, { ...user, id: user.id || uid('usr') }, 'id'),
        })),
      deleteUser: (id) =>
        patch((s) => ({ users: s.users.filter((item) => item.id !== id) })),
      deleteOrder: (orderId) =>
        patch((s) => ({
          orders: s.orders.filter((item) => item.orderId !== orderId),
          earnings: s.earnings.filter((item) => item.orderId !== orderId),
        })),
      updateProfile: (profile) =>
        patch((s) => ({
          profile,
          ...addLog(s, 'Perubahan tersimpan', 'Profil bisnis diperbarui'),
        })),
      updatePrefs: (prefs) => patch(() => ({ prefs })),
      setBudget: (budget) => patch(() => ({ budget })),
      markNotificationsRead: () =>
        patch((s) => ({
          notifications: s.notifications.map((item) => ({ ...item, read: true })),
        })),
      touchLogin: (id) =>
        patch((s) => ({
          users: s.users.map((user) =>
            user.id === id
              ? { ...user, lastLogin: formatDateTime(), status: 'Aktif' }
              : user,
          ),
        })),
    }),
    [replaceData, clearAllData, applyImport, patch],
  );

  const value = useMemo(
    () => ({
      ...state,
      bounds,
      range,
      productMap,
      busy,
      setBusy,
      preset,
      setPreset,
      custom,
      setCustom,
      hasData:
        state.orders.length > 0 ||
        state.unsettled.length > 0 ||
        state.withdrawals.length > 0 ||
        (state.productListReports?.length || 0) > 0 ||
        Boolean(state.productList?.products?.length),
      ...actions,
    }),
    [state, bounds, range, productMap, busy, preset, custom, actions],
  );

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}
