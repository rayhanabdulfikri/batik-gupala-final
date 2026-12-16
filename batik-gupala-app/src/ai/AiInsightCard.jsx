/*
 * AI-PLACEHOLDER: kartu AI INSIGHT hanya dummy untuk UI Front-End.
 * AI Engineer dapat mengganti isi berkas ini (atau menghapusnya) tanpa menyentuh halaman lain.
 * Kontrak data: prop `insights` berisi [{ key, params }]; Back-End: GET /api/v1/insights.
 * Kartu hanya menampilkan ringkasan sebagian; hasil lengkap ada di AiInsightModal.jsx.
 */
import { useState } from 'react';
import SectionCard from '../components/SectionCard.jsx';
import { useLanguage } from '../contexts/LanguageContext.jsx';
import AiInsightModal from './AiInsightModal.jsx';

const PREVIEW_COUNT = 3;

export default function AiInsightCard({ insights }) {
  const { t } = useLanguage();
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <SectionCard
        id="insights"
        className="h-100"
        title={`✦ ${t('Insight bisnis')}`}
        titleBadge={<span className="gh-ai-badge">AI INSIGHT</span>}
        subtitle={
          <>
            {t('Ringkasan performa toko dari data periode yang dipilih...')}{' '}
            <button
              type="button"
              className="gh-link border-0 bg-transparent p-0 align-baseline"
              onClick={() => setIsOpen(true)}
              aria-haspopup="dialog"
            >
              {t('Lihat semua')}
            </button>
          </>
        }
      >
        <ul className="d-grid gap-2 mb-0 ps-3">
          {insights.slice(0, PREVIEW_COUNT).map((item) => (
            <li key={item.key}>{t(item.key, item.params)}</li>
          ))}
        </ul>
      </SectionCard>
      <AiInsightModal
        open={isOpen}
        onClose={() => setIsOpen(false)}
        insights={insights}
      />
    </>
  );
}
