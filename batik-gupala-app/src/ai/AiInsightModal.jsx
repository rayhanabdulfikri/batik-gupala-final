/*
 * AI-PLACEHOLDER: pop-up hasil lengkap AI Insight (gaya pop-up Panduan).
 * AI Engineer dapat mengganti isi berkas ini tanpa menyentuh halaman lain.
 */
import { useState } from 'react';
import ModalDialog from '../components/ModalDialog.jsx';
import { useLanguage } from '../contexts/LanguageContext.jsx';
import { INSIGHT_TOPICS, filterInsightsByTopic } from './aiInsightTopics.js';

export default function AiInsightModal({ open, onClose, insights }) {
  const { t } = useLanguage();
  const [topic, setTopic] = useState('all');
  const visibleInsights = filterInsightsByTopic(insights, topic);

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={`✦ ${t('Insight bisnis')}`}
      subtitle={t('Ringkasan lengkap performa toko pada periode yang dipilih.')}
      footer={
        <button type="button" className="btn btn-gold" onClick={onClose}>
          {t('Tutup')}
        </button>
      }
    >
      <div className="mb-3">
        <label htmlFor="ai-insight-topic" className="gh-label mb-1">
          {t('Tampilkan insight')}
        </label>
        <select
          id="ai-insight-topic"
          name="aiInsightTopic"
          className="form-select gh-input"
          value={topic}
          onChange={(event) => setTopic(event.target.value)}
        >
          {INSIGHT_TOPICS.map((item) => (
            <option key={item.value} value={item.value}>
              {t(item.label)}
            </option>
          ))}
        </select>
      </div>
      {visibleInsights.length === 0 ? (
        <p className="gh-text-secondary text-muted-gh mb-0">
          {t('Belum ada insight untuk topik ini pada periode yang dipilih.')}
        </p>
      ) : (
        <ul className="d-grid gap-2 mb-0 ps-3">
          {visibleInsights.map((item) => (
            <li key={item.key}>{t(item.key, item.params)}</li>
          ))}
        </ul>
      )}
    </ModalDialog>
  );
}
