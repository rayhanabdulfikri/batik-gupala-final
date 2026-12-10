import EmptyState from '../EmptyState.jsx';
import SectionCard from '../SectionCard.jsx';
import StatCard from '../StatCard.jsx';
import { useLanguage } from '../../contexts/LanguageContext.jsx';
import { formatRupiah } from '../../utils/format.js';

export default function AdvertisingPerformanceTab({ advertising, selectedProductName }) {
  const { t } = useLanguage();

  if (!advertising?.available) {
    return (
      <SectionCard
        id="advertising-unavailable"
        title="Advertising Performance"
        subtitle={
          selectedProductName
            ? `Filter produk: ${selectedProductName}`
            : t('Advertising Spend · Attributed Advertising Revenue · ROAS')
        }
      >
        <EmptyState
          icon="alert"
          title={t('Data biaya iklan belum tersedia. ROAS belum dapat dihitung.')}
          text={t(
            'Total GMV bisnis tidak digunakan sebagai pengganti attributed advertising revenue, dan biaya iklan yang belum tersedia tidak dianggap nol.',
          )}
        />
      </SectionCard>
    );
  }

  return (
    <SectionCard
      id="advertising-summary"
      title="Advertising Performance"
      subtitle={advertising.reportingPeriod || t('Metrik iklan tervalidasi')}
    >
      <div className="row g-3">
        <div className="col-12 col-sm-4">
          <StatCard label="Advertising Spend" value={formatRupiah(advertising.spend)} />
        </div>
        <div className="col-12 col-sm-4">
          <StatCard
            label="Attributed Advertising Revenue"
            value={formatRupiah(advertising.attributedRevenue)}
          />
        </div>
        <div className="col-12 col-sm-4">
          <StatCard label="ROAS" value={`${advertising.roas.toFixed(2).replace('.', ',')}x`} />
        </div>
      </div>
    </SectionCard>
  );
}
