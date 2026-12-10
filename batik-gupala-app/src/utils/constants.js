export const APP_NAME = 'Gupala Business Hub';
export const STORAGE_KEY = 'gupala-hub-v2';
export const SESSION_KEY = 'gupala-hub-session';
export const LANGUAGE_KEY = 'gupala-hub-language';
export const SIDEBAR_KEY = 'gupala-hub-sidebar';
export const SIDEBAR_WIDTH_KEY = 'gupala-hub-sidebar-width';
export const SIDEBAR_WIDTH = { min: 208, max: 420, initial: 248 };

export const ROLES = {
  EXECUTIVE: 'Executive',
};

export const ROLE_DESCRIPTIONS = {
  Executive: 'Mengelola seluruh menu, data bisnis, dan anggota tim.',
};

const allRoles = ['Executive'];

// Label memakai bahasa Indonesia sebagai kunci terjemahan (lihat translations.js)
export const NAV_ITEMS = [
  {
    path: '/',
    label: 'Ringkasan',
    icon: 'dashboard',
    group: 'WORKSPACE',
    roles: allRoles,
  },
  {
    path: '/transactions',
    label: 'Transaksi',
    icon: 'transactions',
    group: 'WORKSPACE',
    roles: allRoles,
  },
  {
    path: '/analytics',
    label: 'Analitik',
    icon: 'analytics',
    group: 'WORKSPACE',
    roles: allRoles,
  },
  {
    path: '/products',
    label: 'Produk',
    icon: 'products',
    group: 'WORKSPACE',
    roles: allRoles,
  },
  {
    path: '/expenses',
    label: 'Pengeluaran',
    icon: 'expenses',
    group: 'WORKSPACE',
    roles: allRoles,
  },
  {
    path: '/reports',
    label: 'Laporan Keuangan',
    icon: 'reports',
    group: 'WORKSPACE',
    roles: allRoles,
  },
  {
    path: '/receivables',
    label: 'Piutang TikTok',
    icon: 'transactions',
    group: 'WORKSPACE',
    roles: allRoles,
  },
  {
    path: '/withdrawals',
    label: 'Penarikan & Settlement',
    icon: 'expenses',
    group: 'WORKSPACE',
    roles: allRoles,
  },
  {
    path: '/data/import',
    label: 'Impor Data',
    icon: 'importData',
    group: 'DATA MANAGEMENT',
    roles: allRoles,
  },
  {
    path: '/data/history',
    label: 'Riwayat Impor',
    icon: 'history',
    group: 'DATA MANAGEMENT',
    roles: allRoles,
  },
  {
    path: '/data/quality',
    label: 'Kualitas Data',
    icon: 'quality',
    group: 'DATA MANAGEMENT',
    roles: allRoles,
  },
  {
    path: '/settings',
    label: 'Pengaturan',
    icon: 'settings',
    group: 'SISTEM',
    roles: allRoles,
  },
  {
    path: '/users',
    label: 'Manajemen Pengguna',
    icon: 'users',
    group: 'SISTEM',
    roles: allRoles,
  },
];

// Izin aksi per peran (validasi final tetap dilakukan Back-End)
export const PERMISSIONS = {
  'data.import': allRoles,
  'data.clear': allRoles,
  'order.delete': allRoles,
  'product.edit': allRoles,
  'product.hpp': allRoles,
  'campaign.edit': allRoles,
  'expense.edit': allRoles,
  'business.edit': allRoles,
  'finance.view': allRoles,
  'users.manage': allRoles,
};

export const PRODUCT_TYPES = { KMJ: 'Kemeja', HEM: 'Hem', KAIN: 'Kain' };

export const EXPENSE_CATEGORIES = [
  'Gaji karyawan',
  'Bahan & produksi',
  'Kemasan',
  'Operasional',
  'Foto & konten',
  'Lainnya',
];

export const KIND_LABEL = {
  orders: 'Semua pesanan',
  earnings: 'Pendapatan',
  unsettled: 'Status pembayaran',
  productList: 'Product List',
};

export const DEFAULT_FEE_RATE = 0.187;
