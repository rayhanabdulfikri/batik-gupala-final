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
import { resolveProduct, setSkuProductMap } from '../utils/skuProductMap.js';
import { productsApi, storeApi } from '../services/api.js';
import {
  attachFees,
  buildOrderFees,
  dataBounds,
} from '../utils/metrics.js';
import { resolveRange } from '../utils/dateRange.js';
import { formatDateTime, uid } from '../utils/format.js';
import {
  KIND_LABEL,
  ROLES,
  DEFAULT_CATEGORIES,
  DEFAULT_ROLE_PERMISSIONS,
  ALL_PERMISSIONS,
  PRODUCT_TYPES,
} from '../utils/constants.js';
import { parseSellerSku, normalizeSellerSku, productKey, productName } from '../utils/normalizers.js';

const DataContext = createContext(null);
export const useData = () => useContext(DataContext);

const MAX_LOG_ITEMS = 30;

// Kategori resmi (KMJ/HEM/KAIN) selalu diambil dari kode SKU Seller agar konsisten di database.
const withProductCategory = (product) => ({
  ...product,
  sellerSku: product.sellerSku || product.key,
  typeCode: product.typeCode || parseSellerSku(product.key).typeCode,
});

/*
 * Akun awal untuk login tanpa Back-End.
 * Ganti dengan autentikasi server (hash kata sandi + JWT) saat Back-End siap.
 */
const initialUsers = [
  {
    id: 'usr-admin',
    name: 'Superadmin',
    email: 'admin',
    password: 'admin',
    role: 'Superadmin',
    status: 'Aktif',
    isProtected: true,
    avatar: null,
    lastLogin: null,
  },
  {
    id: 'usr-2',
    name: 'Sasongko Bagaskoro',
    email: 'executive@gupala.id',
    password: 'gupala123',
    role: 'Executive',
    status: 'Aktif',
    isProtected: false,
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
  // Kategori produk (KMJ/HEM/KAIN + tambahan dari penjual).
  productCategories: DEFAULT_CATEGORIES.map((item) => ({ ...item })),
  marketingInvoices: [],
  expenses: [],
  campaigns: [],
  importHistory: [],
};

const initialState = {
  ...emptyBusinessData,
  activity: [],
  notifications: [],
  users: initialUsers,
  // Matriks hak akses per peran; dapat diubah Superadmin dari menu Pengaturan.
  rolePermissions: {
    Superadmin: [...DEFAULT_ROLE_PERMISSIONS.Superadmin],
    Executive: [...DEFAULT_ROLE_PERMISSIONS.Executive],
  },
  profile: {
    businessName: 'Batik Gupala',
    tagline: 'Penjaga Warisan Budaya Nusantara',
    email: 'halo@batikgupala.id',
    phone: '0812-0000-0000',
    shopHandle: '@batikgupala',
  },
  prefs: { dailySummary: true, importAlert: true, lowHppAlert: true },
  budget: 15000000,
  dataSource: 'empty',
};

// Data bisnis disimpan di PostgreSQL (GET /api/store). localStorage hanya untuk
// pengaturan akun/UI agar kuota browser tidak pernah menahan data transaksi.
const PERSISTED_KEYS = [
  'users',
  'rolePermissions',
  'profile',
  'prefs',
  'budget',
  'permissionsVersion',
];

function pickPersisted(state) {
  const result = {};
  PERSISTED_KEYS.forEach((key) => {
    if (state && Object.prototype.hasOwnProperty.call(state, key)) {
      result[key] = state[key];
    }
  });
  return result;
}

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
    if (knownKeys.has(line.sellerSku)) {
      return;
    }
    knownKeys.add(line.sellerSku);
    newProducts.push({
      key: line.sellerSku,
      name: line.sellerSku,
      // SKU ID dari platform disimpan sebagai referensi read-only.
      skuId: line.skuId || '',
      motif: line.motif,
      type: line.type,
      // Kategori resmi diambil dari kode SKU Seller (KMJ/HEM/KAIN) dan disimpan ke database.
      typeCode: line.productKey
        ? String(line.productKey).split('|')[0]
        : parseSellerSku(line.sellerSku).typeCode,
      price: Math.round(
        (Number(line.unitPrice) || 0) -
          (Number(line.sellerDiscount) || 0) / (Number(line.qty) || 1),
      ),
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

// Satu pesanan bisa punya beberapa baris "Pesanan" di Detail pesanan, misalnya dana cair lalu
// ditarik lagi karena retur. Tanggal bayar ikut menjadi kunci (sama dengan API) supaya baris
// itu tidak saling menimpa; baris yang persis sama dari impor ulang tetap terhitung duplikat.
const earningKey = (row) => `${row.orderId}|${row.type}|${row.paidDate || ''}`;

function mergeEarnings(state, result) {
  const earningMap = new Map(state.earnings.map((row) => [earningKey(row), row]));
  let accepted = 0;
  let duplicates = 0;
  result.records.forEach((record) => {
    const key = earningKey(record);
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
  const existing = Array.isArray(state.unsettledSnapshots)
    ? state.unsettledSnapshots
    : [];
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

function mergeInvoices(state, result) {
  const existing = Array.isArray(state.marketingInvoices)
    ? state.marketingInvoices
    : [];
  const invoiceMap = new Map(existing.map((row) => [row.id, row]));
  let accepted = 0;
  let duplicates = 0;
  result.records.forEach((record) => {
    if (invoiceMap.has(record.id)) {
      duplicates += 1;
    } else {
      accepted += 1;
    }
    invoiceMap.set(record.id, record);
  });
  return {
    changes: { marketingInvoices: [...invoiceMap.values()] },
    report: { accepted, duplicates },
  };
}

function mergeProductList(state, result) {
  const existing = Array.isArray(state.productListReports)
    ? state.productListReports
    : [];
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
    ? existing.map((item) =>
        item.reportId === reportEntry.reportId ? reportEntry : item,
      )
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
  if (result.kind === 'invoice') {
    merged = mergeInvoices(state, result);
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
      dataSource: 'import',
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
      ...pickPersisted(loadStored()),
    };
    const storedUsers = merged.users || initialUsers;
    const roleNames = new Set(Object.values(ROLES));
    const migratedUsers = storedUsers
      .filter((user) => !removedDefaultUserIds.has(user.id))
      .map((user) => ({
        ...user,
        role: roleNames.has(user.role) ? user.role : ROLES.EXECUTIVE,
        ...(user.id === 'usr-2' && user.email === 'owner@gupala.id'
          ? { email: 'executive@gupala.id' }
          : {}),
      }));
    // Akun Superadmin bawaan (admin/admin) selalu disediakan dan tidak bisa dihapus.
    const superadminAccount = initialUsers[0];
    const hasDefaultSuperadmin = migratedUsers.some(
      (user) => user.id === superadminAccount.id,
    );
    const withSuperadmin = hasDefaultSuperadmin
      ? migratedUsers
      : [superadminAccount, ...migratedUsers];
    // Akun demo lama tidak lagi Superadmin: peran Executive diatur dari hak akses.
    const normalizedUsers = withSuperadmin.map((user) =>
      user.id === 'usr-2' && user.email === 'executive@gupala.id'
        ? { ...user, role: ROLES.EXECUTIVE, isProtected: false }
        : user,
    );
    // Jaring pengaman: bila Superadmin bawaan dinonaktifkan, aktifkan kembali.
    const storedVersion = merged.permissionsVersion ?? 1;
    const promotedUsers = normalizedUsers.map((user) => {
      if (user.id === superadminAccount.id) {
        return { ...user, role: ROLES.SUPERADMIN, status: 'Aktif', isProtected: true };
      }
      // Migrasi v3: Executive yang punya izin khusus per anggota juga mendapat
      // izin ubah produk & HPP. Migrasi v4: menu Impor Data ditampilkan.
      if (user.role === ROLES.EXECUTIVE && Array.isArray(user.permissions)) {
        const extra = [];
        if (storedVersion < 3) {
          extra.push('product.edit', 'product.hpp');
        }
        if (storedVersion < 4) {
          extra.push('page.import');
        }
        if (extra.length > 0) {
          return {
            ...user,
            permissions: [...new Set([...user.permissions, ...extra])],
          };
        }
      }
      return user;
    });
    // Superadmin selalu memegang semua izin; peran lain mengikuti matriks tersimpan.
    const storedPermissions = merged.rolePermissions || {};
    let executivePermissions = Array.isArray(storedPermissions.Executive)
      ? storedPermissions.Executive.filter((key) => ALL_PERMISSIONS.includes(key))
      : [...DEFAULT_ROLE_PERMISSIONS.Executive];
    // Migrasi v2: impor data kini boleh untuk Executive. Migrasi v3: Executive boleh
    // mengubah produk (termasuk SKU Seller) dan HPP. Migrasi v4: menu Impor Data tampil.
    // Setelah migrasi, sakelar di Manajemen Pengguna kembali menentukan.
    const executiveGrants = [];
    if (storedVersion < 2) {
      executiveGrants.push('data.import');
    }
    if (storedVersion < 3) {
      executiveGrants.push('product.edit', 'product.hpp');
    }
    if (storedVersion < 4) {
      executiveGrants.push('page.import');
    }
    executivePermissions = [
      ...new Set([...executivePermissions, ...executiveGrants]),
    ];
    const rolePermissions = {
      Superadmin: [...ALL_PERMISSIONS],
      Executive: executivePermissions,
    };
    // SKU ID platform dipulihkan dari data pesanan untuk produk yang belum menyimpannya.
    const skuBySeller = new Map();
    (merged.orders || []).forEach((line) => {
      if (!line.sellerSku || skuBySeller.has(line.sellerSku)) {
        return;
      }
      const skuId = line.skuId || String(line.key || '').split('|')[1] || '';
      if (skuId) {
        skuBySeller.set(line.sellerSku, skuId);
      }
    });
    return {
      ...merged,
      permissionsVersion: 4,
      users: promotedUsers.length > 0 ? promotedUsers : initialUsers,
      rolePermissions,
      // Data lama belum punya kategori/SKU ID: lengkapi dari SKU Seller & pesanan.
      productCategories:
        Array.isArray(merged.productCategories) && merged.productCategories.length
          ? merged.productCategories
          : DEFAULT_CATEGORIES.map((item) => ({ ...item })),
      products: (merged.products || []).map((product) => ({
        ...withProductCategory(product),
        skuId: product.skuId || skuBySeller.get(product.key) || '',
      })),
    };
  });
  const [busy, setBusy] = useState(false);
  const [preset, setPreset] = useState('all');
  const [custom, setCustom] = useState({ from: '', to: '' });
  const saveTimer = useRef(null);

  useEffect(() => {
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => saveStored(pickPersisted(state)), 400);
    return () => clearTimeout(saveTimer.current);
  }, [state]);

  // Peta SKU ID -> produk Product List dari database, agar impor pesanan membawa
  // idProduk + nama produk asli untuk ranking produk.
  useEffect(() => {
    let cancelled = false;
    productsApi
      .skuProductMap()
      .then((response) => {
        if (cancelled || !Array.isArray(response?.data)) {
          return;
        }
        setSkuProductMap(response.data);
        // Data yang diimpor sebelum peta SKU tersedia: lengkapi idProduk + nama
        // produk asli dari Product List agar ranking memakai nama asli tanpa impor ulang.
        setState((current) => {
          let changed = false;
          const orders = (current.orders || []).map((line) => {
            if (line.productListingName) {
              return line;
            }
            const skuId = line.skuId || String(line.key || '').split('|')[1] || '';
            const listing = resolveProduct({ skuId, sellerSku: line.sellerSku });
            if (!listing?.productName) {
              return line;
            }
            changed = true;
            return {
              ...line,
              productId: line.productId || listing.productId || null,
              productListingName: listing.productName,
              skuVariation: line.skuVariation || listing.variasi || null,
            };
          });
          return changed ? { ...current, orders } : current;
        });
      })
      .catch(() => {
        // Belum login / API tidak tersedia: ranking memakai nama dari SKU Seller.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const bounds = useMemo(() => dataBounds(state.orders), [state.orders]);
  const range = useMemo(
    () => resolveRange(preset, bounds, custom),
    [preset, bounds, custom],
  );
  const productMap = useMemo(
    () =>
      Object.fromEntries(
        state.products.map((product) => {
          const item = withProductCategory(product);
          return [item.key, item];
        }),
      ),
    [state.products],
  );
  const feesByOrder = useMemo(
    () => buildOrderFees(state.orders, state.earnings, state.unsettled),
    [state.orders, state.earnings, state.unsettled],
  );
  const orders = useMemo(
    () => attachFees(state.orders, feesByOrder),
    [state.orders, feesByOrder],
  );

  const patch = useCallback((buildChanges) => {
    setState((current) => ({ ...current, ...buildChanges(current) }));
  }, []);

  const replaceData = useCallback((payload, source, logTitle, logDetail) => {
    setState((current) => ({
      ...current,
      ...payload,
      ...(Array.isArray(payload.products)
        ? { products: payload.products.map(withProductCategory) }
        : {}),
      dataSource: source,
      ...addLog(current, logTitle, logDetail),
    }));
    // Setelah impor, tampilkan seluruh data yang tersimpan (bukan hanya bulan terbaru).
    setPreset('all');
  }, []);

  const clearAllData = useCallback(() => {
    clearStored();
    setState((current) => ({
      ...initialState,
      users: current.users,
      profile: current.profile,
      prefs: current.prefs,
      rolePermissions: current.rolePermissions,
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

  // Ambil ulang seluruh data bisnis dari PostgreSQL. Dipanggil saat halaman dimuat,
  // setelah login, setelah impor, dan setelah data dikosongkan.
  const hydrateRef = useRef(null);
  const hydrateStore = useCallback(() => {
    if (hydrateRef.current) {
      return hydrateRef.current;
    }
    const promise = storeApi
      .getStore()
      .then((response) => {
        const data = response?.data;
        if (!data) {
          return null;
        }
        setState((current) => ({
          ...current,
          orders: data.orders || [],
          earnings: data.earnings || [],
          feeSummary: data.feeSummary || [],
          withdrawals: data.withdrawals || [],
          unsettled: data.unsettled || [],
          unsettledAt: data.unsettledAt ?? null,
          unsettledSnapshots: data.unsettledSnapshots || [],
          products: (data.products || []).map(withProductCategory),
          productListReports: data.productListReports || [],
          productList: data.productList || null,
          productCategories:
            Array.isArray(data.productCategories) && data.productCategories.length
              ? data.productCategories
              : DEFAULT_CATEGORIES.map((item) => ({ ...item })),
          marketingInvoices: data.marketingInvoices || [],
          expenses: data.expenses || [],
          campaigns: data.campaigns || [],
          importHistory: data.importHistory || [],
          activity: data.activity || [],
          dataSource: data.dataSource || 'empty',
        }));
        // Overview menampilkan seluruh data yang diimpor dari database setelah muat ulang.
        setPreset('all');
        return data;
      })
      .catch(() => null)
      .finally(() => {
        hydrateRef.current = null;
      });
    hydrateRef.current = promise;
    return promise;
  }, []);

  useEffect(() => {
    // Sesi cookie mungkin sudah ada saat halaman dimuat; bila belum login, 401 diabaikan.
    hydrateStore();
  }, [hydrateStore]);

  const actions = useMemo(
    () => ({
      replaceData,
      clearAllData,
      applyImport,
      deleteImportRecord: (id) =>
        patch((s) => ({
          importHistory: s.importHistory.filter((item) => item.id !== id),
        })),
      saveProduct: (input) =>
        patch((s) => {
          const categories =
            Array.isArray(s.productCategories) && s.productCategories.length
              ? s.productCategories
              : DEFAULT_CATEGORIES;
          const labelByCode = Object.fromEntries(
            categories.map((item) => [item.code, item.label]),
          );
          const previousKey = input.previousKey || input.key;
          const sellerSku = normalizeSellerSku(input.sellerSku ?? input.key);
          const parsed = parseSellerSku(sellerSku);
          // Kategori ditentukan penjual; bila kosong ikut kode SKU Seller.
          const typeCode = labelByCode[input.typeCode]
            ? input.typeCode
            : parsed.typeCode;
          const typeLabel = labelByCode[typeCode] || PRODUCT_TYPES[typeCode] || parsed.type;
          const next = {
            ...input,
            key: sellerSku,
            name: sellerSku,
            sellerSku,
            motif: parsed.motif,
            type: typeLabel,
            typeCode,
            hppDummy: false,
          };
          delete next.previousKey;
          const products = upsertItem(
            previousKey !== sellerSku
              ? s.products.filter((item) => item.key !== previousKey)
              : s.products,
            next,
            'key',
          );
          // Baris pesanan ikut diperbarui agar kode SKU/kategori tetap sinkron.
          const orders =
            previousKey !== sellerSku || parsed.typeCode !== typeCode
              ? s.orders.map((line) =>
                  line.sellerSku === previousKey
                    ? {
                        ...line,
                        sellerSku,
                        productKey: productKey(typeCode, parsed.motif),
                        productName: productName(typeLabel, parsed.motif),
                        motif: parsed.motif,
                        type: typeLabel,
                      }
                    : line,
                )
              : s.orders;
          return { products, orders };
        }),
      // Kategori baru ditentukan penjual.
      saveCategory: ({ code, label } = {}) =>
        patch((s) => {
          const cleanCode = String(code || '').trim().toUpperCase();
          const cleanLabel = String(label || '').trim();
          if (!cleanCode || !cleanLabel) {
            return {};
          }
          const existing = Array.isArray(s.productCategories)
            ? s.productCategories
            : DEFAULT_CATEGORIES;
          if (existing.some((item) => item.code === cleanCode)) {
            return {};
          }
          return {
            productCategories: [...existing, { code: cleanCode, label: cleanLabel }],
            ...addLog(
              s,
              'Kategori produk ditambahkan',
              `${cleanCode} · ${cleanLabel}`,
            ),
          };
        }),
      deleteCategory: (code) =>
        patch((s) => {
          const cleanCode = String(code || '').trim().toUpperCase();
          if (!cleanCode) {
            return {};
          }
          const existing = Array.isArray(s.productCategories)
            ? s.productCategories
            : DEFAULT_CATEGORIES;
          const target = existing.find((item) => item.code === cleanCode);
          if (!target) {
            return {};
          }
          return {
            productCategories: existing.filter((item) => item.code !== cleanCode),
            ...addLog(s, 'Kategori produk dihapus', `${cleanCode} · ${target.label}`),
          };
        }),
      // HPP diinput manual per produk pada menu Produk.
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
        patch((s) => {
          const nextUser = { ...user, id: user.id || uid('usr') };
          if (nextUser.id === 'usr-admin') {
            // Akun Superadmin bawaan tidak dapat diturunkan peran atau dinonaktifkan.
            Object.assign(nextUser, {
              role: ROLES.SUPERADMIN,
              status: 'Aktif',
              isProtected: true,
            });
          }
          const exists = s.users.some((item) => item.id === nextUser.id);
          return {
            users: upsertItem(s.users, nextUser, 'id'),
            ...addLog(
              s,
              exists ? 'Anggota diperbarui' : 'Anggota ditambahkan',
              [
                nextUser.name || nextUser.email,
                nextUser.role,
                Array.isArray(nextUser.permissions)
                  ? 'Akses khusus'
                  : nextUser.permissions === null
                    ? 'Akses peran'
                    : null,
              ]
                .filter(Boolean)
                .join(' · '),
            ),
          };
        }),
      deleteUser: (id) =>
        patch((s) => {
          const removed = s.users.find((item) => item.id === id);
          // Akun Superadmin bawaan tidak dapat dihapus.
          if (!removed || id === 'usr-admin') {
            return {};
          }
          return {
            users: s.users.filter((item) => item.id !== id),
            ...addLog(
              s,
              'Anggota dihapus',
              removed?.name || removed?.email || id,
            ),
          };
        }),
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
      // Superadmin selalu penuh; peran lain dapat diatur dari UI.
      toggleRolePermission: (role, permission, allowed) =>
        patch((s) => {
          if (role === ROLES.SUPERADMIN) {
            return {};
          }
          const current = s.rolePermissions?.[role] || [];
          const next = allowed
            ? [...new Set([...current, permission])]
            : current.filter((key) => key !== permission);
          return {
            rolePermissions: {
              ...s.rolePermissions,
              [role]: next.filter((key) => ALL_PERMISSIONS.includes(key)),
            },
            ...addLog(
              s,
              'Hak akses diperbarui',
              `${role} · ${permission} · ${allowed ? 'Diizinkan' : 'Ditolak'}`,
            ),
          };
        }),
      setBudget: (budget) => patch(() => ({ budget })),
      markNotificationsRead: () =>
        patch((s) => ({
          notifications: s.notifications.map((item) => ({ ...item, read: true })),
        })),
      touchLogin: (id) =>
        patch((s) => {
          const account = s.users.find((user) => user.id === id);
          return {
            users: s.users.map((user) =>
              user.id === id
                ? { ...user, lastLogin: formatDateTime(), status: 'Aktif' }
                : user,
            ),
            ...addLog(
              s,
              'Login berhasil',
              [account?.name, account?.role].filter(Boolean).join(' · ') || id,
            ),
          };
        }),
    }),
    [replaceData, clearAllData, applyImport, patch],
  );

  const value = useMemo(
    () => ({
      ...state,
      orders,
      feesByOrder,
      bounds,
      range,
      productMap,
      busy,
      setBusy,
      preset,
      setPreset,
      custom,
      setCustom,
      hydrateStore,
      hasData:
        state.orders.length > 0 ||
        state.unsettled.length > 0 ||
        state.withdrawals.length > 0 ||
        (state.productListReports?.length || 0) > 0 ||
        Boolean(state.productList?.products?.length),
      ...actions,
    }),
    [state, orders, feesByOrder, bounds, range, productMap, busy, preset, custom, actions, hydrateStore],
  );

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}
