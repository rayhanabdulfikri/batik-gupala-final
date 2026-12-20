import { useState } from 'react';
import { useData } from '../contexts/DataContext.jsx';
import { useLanguage } from '../contexts/LanguageContext.jsx';
import { useUI } from '../contexts/UIContext.jsx';
import { dataManagementApi, productsApi } from '../services/api.js';
import { setSkuProductMap } from '../utils/skuProductMap.js';

/*
 * Alur impor file untuk halaman Data Management.
 * File dikirim ke Back-End (POST /api/imports): server yang membaca, membersihkan, dan menyimpan.
 * Sementara halaman dashboard lain belum membaca API, file yang diterima server juga dibaca di
 * browser agar Ringkasan, Transaksi, dan halaman lain tetap terisi.
 */
export default function useFileImport() {
  const { t } = useLanguage();
  const { notify, dismiss } = useUI();
  const { applyImport } = useData();
  const [results, setResults] = useState([]);
  const [isProcessing, setIsProcessing] = useState(false);

  // Salinan lokal untuk halaman yang masih memakai DataContext. Galat di sini tidak
  // memengaruhi hasil impor di server, jadi cukup diabaikan.
  const mirrorToBrowser = async (files, outcomes) => {
    const accepted = new Set(outcomes.filter((item) => item.ok).map((item) => item.name));
    const { importFile } = await import('../utils/importers.js');
    for (const file of files) {
      if (!accepted.has(file.name)) {
        continue;
      }
      try {
        const result = await importFile(file);
        if (!result.fatal) {
          applyImport(result);
        }
      } catch {
        // abaikan
      }
    }
  };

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
    // Segarkan peta SKU -> produk dari database sebelum impor dibaca di browser.
    try {
      const mapResponse = await productsApi.skuProductMap();
      if (Array.isArray(mapResponse?.data)) {
        setSkuProductMap(mapResponse.data);
      }
    } catch {
      // API peta gagal: impor lokal tetap jalan dengan peta tersimpan.
    }
    await mirrorToBrowser(list, outcomes);
    return outcomes;
  };

  const clearResults = () => setResults([]);

  return { results, isProcessing, importFiles, clearResults };
}
