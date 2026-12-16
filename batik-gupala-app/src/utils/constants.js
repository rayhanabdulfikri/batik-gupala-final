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
    path: '/reports',
    label: 'Laporan Keuangan',
    icon: 'reports',
    group: 'WORKSPACE',
    roles: allRoles,
  },
  {
    path: '/funds',
    label: 'Dana TikTok',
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
export const PRODUCT_TYPE_CODES = Object.keys(PRODUCT_TYPES);
export const PRODUCT_TYPE_BY_LABEL = Object.fromEntries(
  Object.entries(PRODUCT_TYPES).map(([code, label]) => [label, code]),
);

// Kategori awal; penjual dapat menambah kategori baru dari menu Produk.
export const DEFAULT_CATEGORIES = Object.entries(PRODUCT_TYPES).map(([code, label]) => ({
  code,
  label,
}));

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
  invoice: 'Biaya Iklan',
};

export const DEFAULT_FEE_RATE = 0.187;

// 41 komponen biaya/potongan platform TikTok Shop yang menjadi pengurang Omzet.
// Daftar ini adalah satu-satunya sumber biaya potongan platform pada laporan:
// baris biaya lain di file Pendapatan tidak dimasukkan ke laporan.
// Komponen yang tidak ada pada file tetap ditampilkan dengan nilai Rp0 agar mudah diaudit.
export const PLATFORM_FEE_COMPONENTS = [
  'Estimasi komisi platform',
  'Biaya layanan pre-order',
  'Biaya layanan Mall',
  'Estimasi biaya pembayaran',
  'Credit card installment - Handling fee',
  'Ongkir yang ditalangi penyedia jasa logistik',
  'Ongkir penggantian (ditanggung pembeli)',
  'Ongkir penukaran (ditanggung pembeli)',
  'Ongkir yang ditanggung platform',
  'Ongkir yang ditanggung pembeli',
  'Pengembalian ongkir yang dibayar pembeli',
  'Ongkir pengembalian barang (yang ditanggung pembeli)',
  'Subsidi ongkir',
  'Biaya pengiriman sesuai jarak dari Program Horison+',
  'Biaya layanan logistik',
  'Penggantian biaya asuransi',
  'Estimasi komisi afiliasi',
  'Komisi mitra afiliasi',
  'Komisi Iklan Toko afiliasi',
  'Deposit komisi afiliasi',
  'Pengembalian dana komisi afiliasi',
  'Komisi iklan toko Mitra Afiliasi',
  'Biaya layanan Program Bebas Ongkir',
  'Komisi dinamis',
  'Biaya layanan Program Growth Xtra',
  'Biaya layanan Khusus LIVE',
  'Biaya layanan Growth Xtra Program Super',
  'Biaya pemrosesan pesanan',
  'Biaya layanan Program EAMS',
  'Biaya layanan Brands Crazy Deal/Flash Sale',
  'Biaya Dilayani Tokopedia',
  'Biaya penanganan Dilayani Tokopedia',
  'Biaya program PayLater',
  'Biaya sumber daya campaign',
  'Biaya layanan penginstalan',
  'PPh Pasal 22 dipungut',
  'Biaya layanan khusus platform',
  'Biaya iklan GMV Max',
  'Voucher GMV Max',
  'Program layanan terkelola (Pajak penjualan)',
  'Program layanan terkelola (Biaya per pesanan)',
];

// Pemetaan label sumber (file ekspor) ke 41 nama komponen resmi di laporan.
// Label sumber yang tidak terdaftar di peta ini dan tidak ada di daftar resmi
// tidak akan masuk ke laporan.
export const FEE_COMPONENT_ALIASES = {
  'Biaya komisi platform': 'Estimasi komisi platform',
  'Biaya Pembayaran': 'Estimasi biaya pembayaran',
  'Biaya pembayaran': 'Estimasi biaya pembayaran',
  'Insurance reimbursement': 'Penggantian biaya asuransi',
  'Komisi Afiliasi': 'Estimasi komisi afiliasi',
  'Komisi afiliasi': 'Estimasi komisi afiliasi',
  'Biaya produk sesuai jarak dari Program Horison+':
    'Biaya pengiriman sesuai jarak dari Program Horison+',
};
