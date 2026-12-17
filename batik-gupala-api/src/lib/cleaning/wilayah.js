// Port normalisasi wilayah dari cleaning data/bersihkan_wilayah.py dan bersihkan_pesanan.py.
import { bersihkanTeks, titleCase } from "./teks.js";

const MAP_PROVINSI = {
  "west java": "Jawa Barat",
  "central java": "Jawa Tengah",
  "east java": "Jawa Timur",
  jakarta: "DKI Jakarta",
  "dki jakarta": "DKI Jakarta",
  yogyakarta: "DI Yogyakarta",
  "special region of yogyakarta": "DI Yogyakarta",
  "di yogyakarta": "DI Yogyakarta",
  "north sumatra": "Sumatera Utara",
  "south sumatra": "Sumatera Selatan",
  "west sumatra": "Sumatera Barat",
  "riau islands": "Kepulauan Riau",
  "bangka belitung islands": "Kepulauan Bangka Belitung",
  "west kalimantan": "Kalimantan Barat",
  "east kalimantan": "Kalimantan Timur",
  "south kalimantan": "Kalimantan Selatan",
  "central kalimantan": "Kalimantan Tengah",
  "north kalimantan": "Kalimantan Utara",
  "south sulawesi": "Sulawesi Selatan",
  "north sulawesi": "Sulawesi Utara",
  "central sulawesi": "Sulawesi Tengah",
  "southeast sulawesi": "Sulawesi Tenggara",
  "west sulawesi": "Sulawesi Barat",
  "north maluku": "Maluku Utara",
  "west nusa tenggara": "Nusa Tenggara Barat",
  "east nusa tenggara": "Nusa Tenggara Timur",
};

const ARAH_INGGRIS_KE_ID = {
  west: "Barat",
  east: "Timur",
  north: "Utara",
  south: "Selatan",
  central: "Tengah",
  southeast: "Tenggara",
};

// Dipakai cek_kualitas: kata bahasa Inggris yang masih tersisa setelah normalisasi.
const POLA_INGGRIS = /\b(west|east|north|south|central|southeast|regency|city)\b/i;

export function bersihkanProvinsi(nilai) {
  const teks = bersihkanTeks(nilai);
  if (!teks) return "";
  return MAP_PROVINSI[teks.toLowerCase()] ?? titleCase(teks);
}

// "Rokan Hulu Regency" -> "Rokan Hulu", "Kab. Bogor" -> "Bogor",
// "West Tanjung Jabung" -> "Tanjung Jabung Barat"
export function bersihkanKabKota(nilai) {
  let teks = bersihkanTeks(nilai);
  if (!teks) return "";
  teks = teks.replace(/\s+(?:regency|city)$/i, "").trim();
  teks = teks
    .replace(/^(?:kabupaten kota|kota administrasi|kab\.?|kabupaten|kota)\s+/i, "")
    .trim();
  const arah = /^(west|east|north|south|central|southeast)\s+(.+)$/i.exec(teks);
  if (arah) {
    return `${titleCase(arah[2].trim())} ${ARAH_INGGRIS_KE_ID[arah[1].toLowerCase()]}`;
  }
  return titleCase(teks);
}

export const masihBerbahasaInggris = (teks) => POLA_INGGRIS.test(String(teks ?? ""));

// Versi regex untuk query SQL (operator ~*), dipakai halaman Kualitas Data.
export const POLA_INGGRIS_SQL = "\\m(west|east|north|south|central|southeast|regency|city)\\M";
