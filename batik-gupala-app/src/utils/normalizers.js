// Normalisasi produk dari data TikTok Shop (dipakai importer & seed)
import { PRODUCT_TYPES } from './constants.js';

const MOTIFS = [
  ['MARTANDA', 'Martanda Rentesan'],
  ['PARANG GODONGAN', 'Parang Godongan'],
  ['SAWUNGGALING', 'Sawunggaling Hong'],
  ['KUSUMA', 'Kusuma Lata'],
  ['PATRAVALI', 'Patravali'],
  ['GEOMETR', 'Geometry Emerald'],
  ['MAYURA', 'Mayura Taru'],
  ['GENI SALJU', 'Geni Salju'],
  ['GODONG', 'Godong Geni'],
  ['LUNGLUNGAN', 'Kembang Lunglungan'],
  ['ANGGREK', 'Anggrek Baby Blue'],
];

export const normalizeSellerSku = (value) =>
  String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim();

export function parseSellerSku(sellerSku = '') {
  const clean = String(sellerSku).toUpperCase().replace(/\s+/g, ' ').trim();
  const parts = clean.split('-').map((s) => s.trim());
  // Kode kategori dapat ditambah penjual, jadi kode apa pun yang valid diterima.
  const typeCode = /^[A-Z0-9]{2,8}$/.test(parts[0] || '') ? parts[0] : 'KMJ';
  const rest = parts.slice(1).join('-');
  const found = MOTIFS.find(([key]) => rest.includes(key));
  const motif = found ? found[1] : 'Motif Lainnya';
  return { typeCode, type: PRODUCT_TYPES[typeCode] || typeCode, motif };
}

export const productKey = (typeCode, motif) => `${typeCode}|${motif}`;
export const productName = (type, motif) => `${motif} · ${type}`;

// Nama produk Product List panjang ("MARTANDA KEMBANG RENTESAN - BATIK BUTTER
// YELLOW - baju kemeja & hem ..."). Untuk tabel, tampilkan bagian identitasnya
// saja; nama lengkap tetap dipakai sebagai tooltip dan kunci pengelompokan.
const DESKRIPSI_UMUM = /\s+(baju|kemeja|blouse|atasan|dress|celana|pakaian)\b/i;

export function shortProductName(name) {
  const clean = String(name ?? '')
    .replace(/\s+/g, ' ')
    .trim();
  // Nama ringkas "Motif · Kategori" dari SKU Seller sudah pendek: biarkan apa adanya.
  if (!clean || clean.includes(' · ')) {
    return clean;
  }
  const cut = clean.search(DESKRIPSI_UMUM);
  return cut > 0 ? clean.slice(0, cut).replace(/[\s-]+$/, '').trim() : clean;
}

export function normalizeSize(variation = '') {
  const last = String(variation).split(',').pop().trim().toUpperCase();
  const match = last.match(/^(S|M|L|XL|XXL|XXXL|XXXXL|XXXXXL)\b/);
  if (match) {
    return match[1];
  }
  if (last.includes('2L')) {
    return 'XXL';
  }
  if (last.includes('3L')) {
    return 'XXXL';
  }
  if (last.includes('4L')) {
    return 'XXXXL';
  }
  if (last.includes('5L')) {
    return 'XXXXXL';
  }
  return last === 'KAIN' ? 'Kain' : 'All size';
}
