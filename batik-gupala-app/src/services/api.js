// Lapisan layanan (service layer).
// Auth, Data Management (impor, riwayat impor, kualitas data, kosongkan data), Produk, Dana TikTok, dan Laporan Keuangan
// memanggil Back-End Express. Halaman lain masih membaca data di browser (DataContext + localStorage)
// sampai endpoint-nya tersedia. Kontrak respons: lihat docs/API_CONTRACT.md.

import { beginLoading, endLoading } from '../utils/loadingBus.js';

export const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000';

export const ENDPOINTS = {
  // Sudah tersambung
  login:
    'POST /api/auth/sign-in/email  { email, password }  (Better Auth, sesi via cookie)',
  me: 'GET /api/auth/get-session',
  logout: 'POST /api/auth/sign-out',
  importFile:
    'POST /api/imports  (multipart: files[] .xlsx/.csv, jenis dikenali otomatis)',
  importHistory: 'GET /api/imports?q=&jenis=&status=&page=&limit=',
  importSummary: 'GET /api/imports/ringkasan',
  importDetail: 'GET|DELETE /api/imports/:id',
  dataQuality: 'GET /api/data-quality?jenis=',
  clearData: 'DELETE /api/data  { konfirmasi: "KOSONGKAN DATA" }',
  orders: 'GET /api/orders?dateFrom=&dateTo=&status=&q=&page=',
  products:
    'GET /api/products?q=&kategori=&statusHpp=&hargaMin=&hargaMax=&hppMin=&hppMax=&urut=&arah=',
  productSummary: 'GET /api/products/ringkasan',
  productDetail: 'GET|PATCH|DELETE /api/products/:sellerSku  (termasuk HPP)',
  productCategories: 'GET|POST /api/product-categories, DELETE /api/product-categories/:kode',
  receivables: 'GET /api/funds/receivables?dateFrom=&dateTo=&days=',
  withdrawals: 'GET /api/funds/withdrawals?dateFrom=&dateTo=&days=',
  adInvoices: 'GET /api/funds/ad-invoices?dateFrom=&dateTo=',
  // Belum tersambung
  orderDetail: 'GET /api/v1/orders/:id',
  deleteOrder: 'DELETE /api/v1/orders/:id',
  summary: 'GET /api/v1/metrics/summary?from=&to=',
  daily: 'GET /api/v1/metrics/daily?from=&to=',
  campaigns: 'GET|POST /api/v1/campaigns, PUT|DELETE /api/v1/campaigns/:id',
  expenses: 'GET|POST /api/v1/expenses, PUT|DELETE /api/v1/expenses/:id',
  pnl: 'GET /api/v1/reports/pnl?from=&to=',
  exportReport: 'GET /api/v1/reports/export?type=pdf|xlsx&from=&to=',
  users: 'GET|POST /api/v1/users, PUT|DELETE /api/v1/users/:id',
  settings: 'GET|PUT /api/v1/settings',
  insight:
    'POST /api/v1/insights  (Gen AI diakses via Back-End, angka berasal dari metrics)',
  translate:
    'POST /api/v1/translate  { text, source, target } -> { text }  (proxy Google Cloud Translation)',
  exchangeRate: 'GET /api/v1/exchange-rate?base=IDR&target=USD  -> { rate }',
  syncStatus: 'GET /api/v1/sync/status  (batch harian 00.00 WIB)',
};

/** Galat dari API: message siap tampil, code dari Back-End (mis. FORBIDDEN, NO_FILE). */
export class ApiError extends Error {
  constructor(message, { status = 0, code = 'NETWORK_ERROR', errors = [] } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.errors = errors;
  }
}

const AUTH_MESSAGES = {
  INVALID_EMAIL_OR_PASSWORD: 'Email atau kata sandi salah.',
  USER_NOT_FOUND: 'Email atau kata sandi salah.',
  INVALID_PASSWORD: 'Kata sandi lama salah.',
  PASSWORD_TOO_SHORT: 'Kata sandi baru terlalu pendek (minimal 8 karakter).',
};

/**
 * Pemanggil fetch bersama. Cookie sesi Better Auth ikut dikirim (credentials: 'include').
 * Respons sukses: { status: 'success', data, meta? }. Galat: { status: 'fail', code, message, errors? }.
 * Endpoint /api/auth/* memakai format bawaan Better Auth ({ code, message }).
 * Permintaan GET dilaporkan ke loadingBus agar overlay "Memuat..." ikut tampil.
 */
async function request(path, options = {}) {
  const track = (options?.method ?? 'GET') === 'GET';
  if (track) {
    beginLoading();
  }
  try {
    return await requestInner(path, options);
  } finally {
    if (track) {
      endLoading();
    }
  }
}

async function requestInner(path, { method = 'GET', body, formData, query } = {}) {
  const search = query
    ? new URLSearchParams(
        Object.entries(query).filter(([, value]) => value !== undefined && value !== ''),
      ).toString()
    : '';
  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}${search ? `?${search}` : ''}`, {
      method,
      credentials: 'include',
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: formData ?? (body === undefined ? undefined : JSON.stringify(body)),
    });
  } catch {
    throw new ApiError(
      'Server API tidak dapat dihubungi. Pastikan Back-End berjalan di ' + API_BASE_URL,
    );
  }

  const text = await response.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  if (!response.ok) {
    const code = json?.code || `HTTP_${response.status}`;
    throw new ApiError(AUTH_MESSAGES[code] || json?.message || response.statusText, {
      status: response.status,
      code,
      errors: json?.errors || [],
    });
  }
  return json;
}

export const authApi = {
  signIn: (email, password) =>
    request('/api/auth/sign-in/email', { method: 'POST', body: { email, password } }),
  /** null bila belum login. */
  getSession: () => request('/api/auth/get-session'),
  signOut: () => request('/api/auth/sign-out', { method: 'POST', body: {} }),
  /** body: { name?, image? } */
  updateUser: (body) => request('/api/auth/update-user', { method: 'POST', body }),
  changePassword: ({ currentPassword, newPassword }) =>
    request('/api/auth/change-password', {
      method: 'POST',
      body: { currentPassword, newPassword, revokeOtherSessions: true },
    }),
};

export const dataManagementApi = {
  uploadImports(files) {
    const formData = new FormData();
    Array.from(files).forEach((file) => formData.append('files', file));
    return request('/api/imports', { method: 'POST', formData });
  },
  listImports: (query) => request('/api/imports', { query }),
  getImportSummary: () => request('/api/imports/ringkasan'),
  getImport: (id) => request(`/api/imports/${encodeURIComponent(id)}`),
  deleteImport: (id) =>
    request(`/api/imports/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  getDataQuality: (jenis) => request('/api/data-quality', { query: { jenis } }),
  clearData: (konfirmasi) =>
    request('/api/data', { method: 'DELETE', body: { konfirmasi } }),
};

// Log aktivitas seluruh pengguna (khusus superadmin).
export const activityApi = {
  list: (query) => request('/api/activity', { query }),
  actors: () => request('/api/activity/pengguna'),
};

const skuPath = (sellerSku) => `/api/products/${encodeURIComponent(sellerSku)}`;

export const productsApi = {
  listProducts: (query) => request('/api/products', { query }),
  skuProductMap: () => request('/api/products/sku-map'),
  getSummary: () => request('/api/products/ringkasan'),
  getProduct: (sellerSku) => request(skuPath(sellerSku)),
  /** body: { sellerSku?, kodeKategori?, hargaJual?, hpp?, aktif? } (minimal satu). */
  updateProduct: (sellerSku, body) =>
    request(skuPath(sellerSku), { method: 'PATCH', body }),
  deleteProduct: (sellerSku) => request(skuPath(sellerSku), { method: 'DELETE' }),
  listCategories: () => request('/api/product-categories'),
  createCategory: (kode, label) =>
    request('/api/product-categories', { method: 'POST', body: { kode, label } }),
  deleteCategory: (kode) =>
    request(`/api/product-categories/${encodeURIComponent(kode)}`, { method: 'DELETE' }),
};

// Dana TikTok. `days` (daftar tanggal) dikirim bila periode berupa tanggal-tanggal terpilih.
const periodQuery = ({ from, to, days } = {}) =>
  Array.isArray(days) && days.length > 0
    ? { days: days.join(',') }
    : { dateFrom: from || undefined, dateTo: to || undefined };

export const fundsApi = {
  getReceivables: (period) =>
    request('/api/funds/receivables', { query: periodQuery(period) }),
  getWithdrawals: (period) =>
    request('/api/funds/withdrawals', { query: periodQuery(period) }),
  getAdInvoices: ({ from, to } = {}) =>
    request('/api/funds/ad-invoices', { query: periodQuery({ from, to }) }),
};

// Laporan Keuangan. Tanggal awal/akhir dan daftar tanggal terpilih dikirim bersamaan,
// sama dengan filter periode di client. Tanpa periode, API memakai rentang seluruh pesanan.
export const reportsApi = {
  getFinancial: ({ from, to, days } = {}) =>
    request('/api/reports/financial', {
      query: {
        dateFrom: from || undefined,
        dateTo: to || undefined,
        days: Array.isArray(days) && days.length > 0 ? days.join(',') : undefined,
      },
    }),
};

// Snapshot data bisnis dashboard dari PostgreSQL (dipakai DataContext saat halaman dimuat).
export const storeApi = {
  getStore: () => request('/api/store'),
};

// Simulasi latensi jaringan agar indikator "sedang diproses" terlihat
export const simulateLatency = (ms = 600) =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

// Kurs cadangan bila API kurs belum tersedia (1 IDR dalam USD).
export const FALLBACK_USD_RATE = 0.000062;

export async function fetchExchangeRate() {
  try {
    const response = await fetch(
      `${API_BASE_URL}/api/v1/exchange-rate?base=IDR&target=USD`,
    );
    if (!response.ok) {
      throw new Error('Kurs tidak tersedia');
    }
    const data = await response.json();
    return Number(data.rate) || FALLBACK_USD_RATE;
  } catch {
    return FALLBACK_USD_RATE;
  }
}
