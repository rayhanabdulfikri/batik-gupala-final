import { useLanguage } from '../contexts/LanguageContext.jsx';

const toneByLabel = {
  Selesai: 'success',
  Aktif: 'success',
  Terhubung: 'success',
  Dikirim: 'info',
  Diundang: 'info',
  Executive: 'gold',
  Sebagian: 'warning',
  Dijeda: 'warning',
  Dibatalkan: 'danger',
  Gagal: 'danger',
  Nonaktif: 'neutral',
};

export default function StatusBadge({ children, tone }) {
  const { t } = useLanguage();
  const badgeTone = tone || toneByLabel[children] || 'neutral';
  return <span className={`gh-badge gh-badge-${badgeTone}`}>{t(children)}</span>;
}
