/*
 * DUMMY-DATA: simulasi impor untuk menguji notifikasi, riwayat, dan bullet Aktivitas terbaru.
 * Dengan SIMULATION_ENABLED = true, file .csv/.xlsx apa pun diterima walau kolom atau isinya
 * tidak sesuai format TikTok Shop. Data transaksi asli TIDAK berubah; hanya riwayat dan log.
 * Hapus berkas ini (dan percabangan `simulated` di DataContext/useFileImport) saat Back-End siap.
 *
 * Kata kunci pada nama file untuk menguji status:
 *   "gagal"    -> Gagal (bullet merah)
 *   "sebagian" -> Sebagian (bullet emas)
 *   lainnya    -> Selesai (bullet hijau)
 */
export const SIMULATION_ENABLED = true;

const KIND_SIMULATED = 'Simulasi';

export function simulateImportFile(file, realError) {
  const name = file.name.toLowerCase();
  let status = 'Selesai';
  if (name.includes('gagal') || file.size === 0) {
    status = 'Gagal';
  } else if (name.includes('sebagian')) {
    status = 'Sebagian';
  }
  const rows = Math.max(1, Math.round(file.size / 120));
  return {
    kind: 'simulated',
    kindLabel: KIND_SIMULATED,
    fileName: file.name,
    simulatedStatus: status,
    simulatedRows: rows,
    realError: realError || '',
    rejected: status === 'Selesai' ? [] : new Array(Math.ceil(rows / 10)).fill(null),
  };
}

const LOG_TITLES = {
  Selesai: 'Impor simulasi selesai',
  Sebagian: 'Data simulasi diperiksa ulang',
  Gagal: 'Impor simulasi gagal',
};

export function applySimulatedImport(state, result, helpers) {
  const { addLog, uid, maxItems } = helpers;
  const isFailed = result.simulatedStatus === 'Gagal';
  const accepted = isFailed ? 0 : result.simulatedRows - result.rejected.length;
  const historyItem = {
    id: uid('imp'),
    time: new Date().toISOString(),
    kind: KIND_SIMULATED,
    fileName: result.fileName,
    accepted,
    duplicates: 0,
    rejected: result.rejected.length,
    status: result.simulatedStatus,
  };
  const detail = `${KIND_SIMULATED} · ${result.fileName}`;
  return {
    next: {
      ...state,
      importHistory: [historyItem, ...state.importHistory].slice(0, maxItems),
      ...addLog(state, LOG_TITLES[result.simulatedStatus], detail),
    },
    report: { accepted, duplicates: 0 },
  };
}
