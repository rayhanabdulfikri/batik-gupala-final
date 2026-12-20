import { useState } from 'react';
import { useData } from '../contexts/DataContext.jsx';
import { useLanguage } from '../contexts/LanguageContext.jsx';
import { useUI } from '../contexts/UIContext.jsx';
import { dataManagementApi } from '../services/api.js';

/*
 * Alur impor file untuk halaman Data Management.
 * File dikirim ke Back-End (POST /api/imports): server yang membaca, membersihkan, dan menyimpan.
 * Setelah selesai, dashboard memuat ulang data bisnis langsung dari PostgreSQL (GET /api/store).
 */
export default function useFileImport() {
  const { t } = useLanguage();
  const { notify, dismiss } = useUI();
  const { hydrateStore } = useData();
  const [results, setResults] = useState([]);
  const [isProcessing, setIsProcessing] = useState(false);

  const importFiles = async (files) => {
    const list = Array.from(files);
    setIsProcessing(true);
    const loadingId = notify('loading', t('Memproses file...'), '', 0);
    let outcomes;
    try {
      const response = await dataManagementApi.uploadImports(list);
      outcomes = response.data.map((item) => ({
        id: item.idImpor,
        name: item.namaFile,
        ok: item.status !== 'Gagal',
        status: item.status,
        kind: item.labelJenis,
        accepted: item.diterima,
        duplicates: item.duplikat,
        rejected: item.ditolak,
        rejectedRows: item.barisDitolak,
        error: item.pesan || 'Impor gagal',
      }));
    } catch (error) {
      // Seluruh unggahan ditolak sebelum diproses (format file, ukuran, sesi habis, server mati).
      outcomes = list.map((file) => ({
        name: file.name,
        ok: false,
        error: error.message,
        rejectedRows: [],
      }));
    }
    dismiss(loadingId);
    setResults(outcomes);
    setIsProcessing(false);

    const failedCount = outcomes.filter((item) => !item.ok).length;
    if (failedCount === outcomes.length) {
      notify('danger', t('Impor gagal'), t(outcomes[0].error));
    } else if (failedCount > 0 || outcomes.some((item) => item.status === 'Sebagian')) {
      notify('warning', t('Impor selesai sebagian'));
    } else {
      notify(
        'success',
        t('Impor data selesai'),
        t('{count} file tersimpan di server.', { count: outcomes.length }),
      );
    }
    // Muat ulang data bisnis dari PostgreSQL agar dashboard sama dengan isi database.
    await hydrateStore();
    return outcomes;
  };

  const clearResults = () => setResults([]);

  return { results, isProcessing, importFiles, clearResults };
}
