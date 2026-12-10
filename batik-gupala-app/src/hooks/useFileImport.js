import { useState } from 'react';
import { useData } from '../contexts/DataContext.jsx';
import { useLanguage } from '../contexts/LanguageContext.jsx';
import { useUI } from '../contexts/UIContext.jsx';
import { SIMULATION_ENABLED, simulateImportFile } from '../dummy/simulatedImport.js';
import { KIND_LABEL } from '../utils/constants.js';

/*
 * Alur impor file bersama untuk halaman Data Management.
 * Parser berjalan di client; penyimpanan permanen dikerjakan Back-End (POST /api/v1/imports).
 */
export default function useFileImport() {
  const { t } = useLanguage();
  const { notify, dismiss } = useUI();
  const { applyImport } = useData();
  const [results, setResults] = useState([]);
  const [isProcessing, setIsProcessing] = useState(false);

  const importOneFile = async (file, importFile) => {
    let result;
    try {
      result = await importFile(file);
      if (result.fatal) {
        throw new Error(result.fatal);
      }
    } catch (error) {
      if (!SIMULATION_ENABLED) {
        return { name: file.name, ok: false, error: error.message, rejected: [] };
      }
      result = simulateImportFile(file, error.message);
    }
    const report = applyImport(result);
    return {
      name: file.name,
      ok: result.simulatedStatus !== 'Gagal',
      error: result.realError || 'Impor simulasi gagal',
      kind: KIND_LABEL[result.kind] || result.kindLabel,
      rejected: result.rejected,
      ...report,
    };
  };

  const importFiles = async (files) => {
    setIsProcessing(true);
    const loadingId = notify('loading', t('Memproses file...'), '', 0);
    const { importFile } = await import('../utils/importers.js');
    const outcomes = [];
    for (const file of files) {
      outcomes.push(await importOneFile(file, importFile));
    }
    dismiss(loadingId);
    setResults(outcomes);
    setIsProcessing(false);
    const failedCount = outcomes.filter((item) => !item.ok).length;
    if (failedCount === outcomes.length) {
      notify('danger', t('Impor gagal'), t(outcomes[0].error));
    } else if (failedCount > 0) {
      notify('warning', t('Impor selesai sebagian'));
    } else {
      notify(
        'success',
        t('Impor data selesai'),
        t('{count} file berhasil dibaca.', { count: outcomes.length }),
      );
    }
  };

  const clearResults = () => setResults([]);

  return { results, isProcessing, importFiles, clearResults };
}
