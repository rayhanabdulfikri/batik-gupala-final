// Penyimpanan lokal (localStorage). Akan digantikan pemanggilan API Back-End (lihat services/api.js).
import { STORAGE_KEY, SESSION_KEY } from './constants.js';

export function loadStored() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveStored(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export const clearStored = () => {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* abaikan */
  }
};
export const loadSession = () => {
  try {
    return JSON.parse(localStorage.getItem(SESSION_KEY));
  } catch {
    return null;
  }
};
export const saveSession = (s) => {
  try {
    s
      ? localStorage.setItem(SESSION_KEY, JSON.stringify(s))
      : localStorage.removeItem(SESSION_KEY);
  } catch {
    /* abaikan */
  }
};
