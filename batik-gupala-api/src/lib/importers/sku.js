// Normalisasi Seller SKU. Disamakan dengan batik-gupala-app/src/utils/normalizers.js.
import { PRODUCT_TYPES } from "../../constants.js";

const MOTIFS = [
  ["MARTANDA", "Martanda Rentesan"],
  ["PARANG GODONGAN", "Parang Godongan"],
  ["SAWUNGGALING", "Sawunggaling Hong"],
  ["KUSUMA", "Kusuma Lata"],
  ["PATRAVALI", "Patravali"],
  ["GEOMETR", "Geometry Emerald"],
  ["MAYURA", "Mayura Taru"],
  ["GENI SALJU", "Geni Salju"],
  ["GODONG", "Godong Geni"],
  ["LUNGLUNGAN", "Kembang Lunglungan"],
  ["ANGGREK", "Anggrek Baby Blue"],
];

export const normalizeSellerSku = (value) => String(value ?? "").replace(/\s+/g, " ").trim();

// "KMJ-MARTANDA RENTESAN L" -> { kodeKategori: "KMJ", label: "Kemeja", motif: "Martanda Rentesan" }
export function parseSellerSku(sellerSku) {
  const clean = String(sellerSku ?? "").toUpperCase().replace(/\s+/g, " ").trim();
  const parts = clean.split("-").map((s) => s.trim());
  const kodeKategori = /^[A-Z0-9]{2,8}$/.test(parts[0] || "") ? parts[0] : "KMJ";
  const rest = parts.slice(1).join("-");
  const found = MOTIFS.find(([key]) => rest.includes(key));
  return {
    kodeKategori,
    label: PRODUCT_TYPES[kodeKategori] ?? kodeKategori,
    motif: found ? found[1] : "Motif Lainnya",
  };
}
