export const APP_NAME = 'Gupala Business Hub';
export const STORAGE_KEY = 'gupala-hub-v2';
export const SESSION_KEY = 'gupala-hub-session';
export const LANGUAGE_KEY = 'gupala-hub-language';
export const SIDEBAR_KEY = 'gupala-hub-sidebar';
export const SIDEBAR_WIDTH_KEY = 'gupala-hub-sidebar-width';
export const SIDEBAR_WIDTH = { min: 208, max: 420, initial: 248 };

export const ROLES = {
  SUPERADMIN: 'Superadmin',
  EXECUTIVE: 'Executive',
};

// Peran dari Back-End (Better Auth, kolom user.role) ke label peran di client.
export const ROLE_BY_API = {
  superadmin: ROLES.SUPERADMIN,
  executive: ROLES.EXECUTIVE,
};

// Aksi yang di Back-End hanya boleh dilakukan superadmin. Izin ini tidak dapat diberikan
// ke peran atau anggota lain karena server tetap akan menolaknya (403).
export const SERVER_SUPERADMIN_PERMISSIONS = ['data.clear'];

export const ROLE_DESCRIPTIONS = {
  Superadmin: 'Akses penuh: seluruh menu, pengaturan hak akses, dan manajemen pengguna.',
  Executive:
    'Akses operasional harian tanpa manajemen pengguna dan pengaturan hak akses.',
};

// Daftar izin yang dapat diatur per peran (menu diawali "page.").
export const PERMISSION_CATALOG = [
  { key: 'page.overview', label: 'Menu Ringkasan', group: 'Menu' },
  { key: 'page.transactions', label: 'Menu Transaksi', group: 'Menu' },
  { key: 'page.analytics', label: 'Menu Analitik', group: 'Menu' },
  { key: 'page.products', label: 'Menu Produk', group: 'Menu' },
  { key: 'page.reports', label: 'Menu Laporan Keuangan', group: 'Menu' },
  { key: 'page.funds', label: 'Menu Dana TikTok', group: 'Menu' },
  { key: 'page.import', label: 'Menu Impor Data', group: 'Menu' },
  { key: 'page.history', label: 'Menu Riwayat Impor', group: 'Menu' },
  { key: 'page.quality', label: 'Menu Kualitas Data', group: 'Menu' },
  { key: 'page.settings', label: 'Menu Pengaturan', group: 'Menu' },
  { key: 'page.users', label: 'Menu Manajemen Pengguna', group: 'Menu' },
  { key: 'page.activity', label: 'Menu Log Aktivitas', group: 'Menu' },
  { key: 'data.import', label: 'Impor data', group: 'Data' },
  { key: 'data.clear', label: 'Kosongkan data', group: 'Data' },
  { key: 'order.delete', label: 'Hapus pesanan', group: 'Data' },
  { key: 'product.edit', label: 'Ubah produk', group: 'Produk' },
  { key: 'product.hpp', label: 'Ubah HPP produk', group: 'Produk' },
  { key: 'campaign.edit', label: 'Kelola kampanye', group: 'Marketing' },
  { key: 'expense.edit', label: 'Kelola pengeluaran', group: 'Keuangan' },
  { key: 'finance.view', label: 'Lihat nilai uang', group: 'Keuangan' },
  { key: 'business.edit', label: 'Ubah profil bisnis', group: 'Sistem' },
  { key: 'users.manage', label: 'Kelola anggota tim', group: 'Sistem' },
  { key: 'roles.edit', label: 'Atur hak akses', group: 'Sistem' },
];

export const ALL_PERMISSIONS = PERMISSION_CATALOG.map((item) => item.key);

// Superadmin selalu memegang semua izin (tidak dapat dikurangi dari UI).
// Executive default: operasional harian termasuk impor data, ubah produk, dan HPP;
// aksi administrasi diberikan oleh Superadmin.
export const DEFAULT_ROLE_PERMISSIONS = {
  Superadmin: [...ALL_PERMISSIONS],
  Executive: [
    'page.overview',
    'page.transactions',
    'page.analytics',
    'page.products',
    'page.reports',
    'page.funds',
    'page.import',
    'page.history',
    'page.quality',
    'page.settings',
    'data.import',
    'product.edit',
    'product.hpp',
    'finance.view',
  ],
};

// Label memakai bahasa Indonesia sebagai kunci terjemahan (lihat translations.js)
export const NAV_ITEMS = [
  {
    path: '/',
    label: 'Ringkasan',
    icon: 'dashboard',
    group: 'WORKSPACE',
    permission: 'page.overview',
  },
  {
    path: '/transactions',
    label: 'Transaksi',
    icon: 'transactions',
    group: 'WORKSPACE',
    permission: 'page.transactions',
  },
  {
    path: '/analytics',
    label: 'Analitik',
    icon: 'analytics',
    group: 'WORKSPACE',
    permission: 'page.analytics',
  },
  {
    path: '/products',
    label: 'Produk',
    icon: 'products',
    group: 'WORKSPACE',
    permission: 'page.products',
  },
  {
    path: '/reports',
    label: 'Laporan Keuangan',
    icon: 'reports',
    group: 'WORKSPACE',
    permission: 'page.reports',
  },
  {
    path: '/funds',
    label: 'Dana TikTok',
    icon: 'expenses',
    group: 'WORKSPACE',
    permission: 'page.funds',
  },
  {
    path: '/data/import',
    label: 'Impor Data',
    icon: 'importData',
    group: 'DATA MANAGEMENT',
    permission: 'page.import',
  },
  {
    path: '/data/history',
    label: 'Riwayat Impor',
    icon: 'history',
    group: 'DATA MANAGEMENT',
    permission: 'page.history',
  },
  {
    path: '/data/quality',
    label: 'Kualitas Data',
    icon: 'quality',
    group: 'DATA MANAGEMENT',
    permission: 'page.quality',
  },
  {
    path: '/settings',
    label: 'Pengaturan',
    icon: 'settings',
    group: 'SISTEM',
    permission: 'page.settings',
  },
  {
    path: '/users',
    label: 'Manajemen Pengguna',
    icon: 'users',
    group: 'SISTEM',
    permission: 'page.users',
  },
  {
    path: '/activity',
    label: 'Log Aktivitas',
    icon: 'history',
    group: 'SISTEM',
    permission: 'page.activity',
  },
];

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
