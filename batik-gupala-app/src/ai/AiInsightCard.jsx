/*
 * AI-PLACEHOLDER: kartu AI INSIGHT hanya dummy untuk UI Front-End.
 * AI Engineer dapat mengganti isi berkas ini (atau menghapusnya) tanpa menyentuh halaman lain.
 * Kontrak data: prop `insights` berisi [{ key, params }]; Back-End: GET /api/v1/insights.
 */
import SectionCard from '../components/SectionCard.jsx';
import { useLanguage } from '../contexts/LanguageContext.jsx';

export default function AiInsightCard({ insights }) {
  const { t } = useLanguage();
  return (
    <SectionCard
      id="insights"
      className="h-100"
      title={`✦ ${t('Insight bisnis')}`}
      titleBadge={<span className="gh-ai-badge">AI INSIGHT</span>}
      subtitle={t('Contoh tampilan. Isi akan diganti oleh model AI.')}
    >
      <ul className="d-grid gap-2 mb-0 ps-3">
        {insights.map((item) => (
          <li key={item.key}>{t(item.key, item.params)}</li>
        ))}
      </ul>
    </SectionCard>
  );
}
