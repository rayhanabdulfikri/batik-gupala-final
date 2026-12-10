/*
 * Setup terjemahan otomatis via Google Translate.
 * Kunci API Google TIDAK boleh berada di Front-End. Back-End menyediakan proxy
 * POST /api/v1/translate ke Google Cloud Translation (v2/v3) lalu mengembalikan { text }.
 * Kamus statis (utils/translations.js) tetap menjadi sumber utama untuk teks antarmuka;
 * layanan ini hanya untuk teks dinamis (mis. isi AI INSIGHT, catatan, nama kampanye).
 */
import { API_BASE_URL } from './api.js';

const CACHE_KEY = 'gupala-hub-translate-cache';

function readCache() {
  try {
    return JSON.parse(localStorage.getItem(CACHE_KEY)) || {};
  } catch {
    return {};
  }
}

function writeCache(cache) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
  } catch {
    return;
  }
}

export async function translateText(text, target, source = 'id') {
  if (!text || source === target) {
    return text;
  }
  const cacheKey = `${source}:${target}:${text}`;
  const cache = readCache();
  if (cache[cacheKey]) {
    return cache[cacheKey];
  }
  try {
    const response = await fetch(`${API_BASE_URL}/api/v1/translate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, source, target }),
    });
    if (!response.ok) {
      throw new Error('Terjemahan tidak tersedia');
    }
    const data = await response.json();
    const translated = data.text || text;
    writeCache({ ...cache, [cacheKey]: translated });
    return translated;
  } catch {
    return text;
  }
}
