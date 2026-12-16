// Lapisan layanan (service layer). Saat ini data dikelola di browser (DataContext + localStorage).
// Untuk Full-Stack: ganti isi fungsi di bawah dengan pemanggilan Axios ke Back-End Express,
// tanpa mengubah komponen/halaman. Kontrak endpoint disepakati di sini (lihat juga README.md).
// import axios from 'axios';
// export const http = axios.create({ baseURL: API_BASE_URL, withCredentials: true });

export const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000';

export const ENDPOINTS = {
  login: 'POST /api/v1/auth/login',
  me: 'GET /api/v1/auth/me',
  importFile:
    'POST /api/v1/imports            (multipart: file .xlsx/.csv, kind otomatis)',
  importHistory: 'GET /api/v1/imports',
  orders: 'GET /api/v1/orders?from=&to=&status=&q=&page=',
  orderDetail: 'GET /api/v1/orders/:id',
  deleteOrder: 'DELETE /api/v1/orders/:id',
  summary: 'GET /api/v1/metrics/summary?from=&to=',
  daily: 'GET /api/v1/metrics/daily?from=&to=',
  products: 'GET|POST /api/v1/products, PUT|DELETE /api/v1/products/:key  (termasuk HPP)',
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

// Simulasi latensi jaringan agar indikator "sedang diproses" terlihat
export const simulateLatency = (ms = 600) =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

// DUMMY-DATA: kurs cadangan bila API belum tersedia (1 IDR dalam USD)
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
