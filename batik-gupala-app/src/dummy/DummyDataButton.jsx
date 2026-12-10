/*
 * DUMMY-DATA: seluruh folder src/dummy hanya untuk uji tampilan.
 * Hapus folder ini beserta semua blok bertanda "DUMMY-DATA" sebelum deployment.
 */
import { useState } from 'react';
import Icon from '../components/Icons.jsx';
import { useData } from '../contexts/DataContext.jsx';
import { useLanguage } from '../contexts/LanguageContext.jsx';
import { useUI } from '../contexts/UIContext.jsx';
import { generateDummyData } from './generateDummyData.js';

export default function DummyDataButton({ className = 'btn btn-outline-secondary' }) {
  const { replaceData } = useData();
  const { t } = useLanguage();
  const { notify } = useUI();
  const [loading, setLoading] = useState(false);

  const loadDummyData = async () => {
    setLoading(true);
    const payload = await generateDummyData();
    replaceData(
      payload,
      'dummy',
      'Data dummy dimuat',
      `${payload.orders.length} baris pesanan dari seed TikTok Shop`,
    );
    setLoading(false);
    notify(
      'success',
      t('Data dummy dimuat'),
      t('Data asli TikTok Shop dilengkapi HPP, iklan, dan pengeluaran simulasi.'),
    );
  };

  return (
    <button
      type="button"
      className={className}
      onClick={loadDummyData}
      disabled={loading}
    >
      <Icon
        name={loading ? 'loading' : 'database'}
        size={18}
        className={loading ? 'gh-spin' : ''}
      />
      {loading ? t('Memuat...') : t('Muat Data Dummy')}
    </button>
  );
}
