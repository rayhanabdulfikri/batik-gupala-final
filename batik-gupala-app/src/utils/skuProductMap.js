// Peta SKU ID -> produk Product List dari database (GET /api/products/sku-map).
// Importer memakainya agar baris pesanan membawa idProduk + nama produk asli,
// sehingga ranking produk di Ringkasan bisa dikelompokkan per nama produk.
const STORAGE_KEY = 'gupala.skuProductMap.v1';

let cache = null;

const emptyMap = () => ({ bySku: {}, bySellerSku: {} });

export function getSkuProductMap() {
  if (cache) {
    return cache;
  }
  cache = emptyMap();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    if (parsed?.bySku && parsed?.bySellerSku) {
      cache = parsed;
    }
  } catch {
    // localStorage tidak tersedia: pakai peta kosong.
  }
  return cache;
}

export function setSkuProductMap(rows = []) {
  const map = emptyMap();
  rows.forEach((row) => {
    if (!row?.idSku && !row?.sellerSku) {
      return;
    }
    // Variasi tetap disimpan walau SKU belum punya produk, karena dipakai
    // kolom Produk di Daftar transaksi.
    const entry = {
      productId: row.idProduk ? String(row.idProduk) : null,
      productName: row.namaProduk || '',
      variasi: row.variasi || '',
    };
    if (row.idSku) {
      map.bySku[String(row.idSku)] = entry;
    }
    if (row.sellerSku && !map.bySellerSku[String(row.sellerSku)]) {
      map.bySellerSku[String(row.sellerSku)] = entry;
    }
  });
  cache = map;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    // abaikan bila penyimpanan penuh/ditolak
  }
  return map;
}

export function resolveProduct({ skuId, sellerSku } = {}) {
  const map = getSkuProductMap();
  return (
    (skuId && map.bySku[String(skuId)]) ||
    (sellerSku && map.bySellerSku[String(sellerSku)]) ||
    null
  );
}

// Variasi (kolom Variation SKU) dari tabel sku, contoh:
// "MARTANDA KEMBANG RENTESAN Lengan Panjang (KEMEJA), XL".
export function resolveVariation({ skuId, sellerSku } = {}) {
  return resolveProduct({ skuId, sellerSku })?.variasi || '';
}
