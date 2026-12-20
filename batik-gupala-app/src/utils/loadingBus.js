// Penghitung permintaan GET yang sedang berjalan, dipakai overlay muat global.
let pending = 0;
const listeners = new Set();

function emit() {
  listeners.forEach((listener) => listener(pending));
}

export function beginLoading() {
  pending += 1;
  emit();
}

export function endLoading() {
  pending = Math.max(0, pending - 1);
  emit();
}

export function subscribeLoading(listener) {
  listeners.add(listener);
  listener(pending);
  return () => listeners.delete(listener);
}
