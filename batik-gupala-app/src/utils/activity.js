/*
 * Menentukan tingkat aktivitas dari judulnya untuk bullet warna lampu lalu lintas.
 * danger: gagal atau penghapusan; success: berhasil atau siap; warning: perubahan lain.
 * Back-End dapat mengirim field `level` langsung (info | success | warning | danger).
 */
const DANGER_PATTERN = /hapus|gagal|ditolak|error|dihapus/i;
const SUCCESS_PATTERN = /selesai|berhasil|siap|ditambahkan|dibuat|impor/i;

export function getActivityTone(item) {
  if (item.level) {
    return item.level === 'info' ? 'success' : item.level;
  }
  if (DANGER_PATTERN.test(item.title)) {
    return 'danger';
  }
  if (SUCCESS_PATTERN.test(item.title)) {
    return 'success';
  }
  return 'warning';
}
