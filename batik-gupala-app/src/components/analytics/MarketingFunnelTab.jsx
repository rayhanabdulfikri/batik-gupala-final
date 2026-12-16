import EmptyState from '../EmptyState.jsx';
import SectionCard from '../SectionCard.jsx';
import StatCard from '../StatCard.jsx';
import InfoTip from '../InfoTip.jsx';
import { COLORS, HBars } from '../Charts.jsx';
import { useLanguage } from '../../contexts/LanguageContext.jsx';
import { getFeatureHelp } from '../../utils/featureHelp.js';
import { formatNumber, formatPercent } from '../../utils/format.js';

const formatRate = (v) => (v === null || v === undefined ? 'N/A' : formatPercent(v, 2));

export default function MarketingFunnelTab({ productList }) {
  const { t } = useLanguage();
  const funnel = productList?.funnel;

  if (!funnel) {
    return (
      <SectionCard
        id="pl-funnel-empty"
        title="Marketing Funnel"
        subtitle="Impresi → Klik → Tambah ke Keranjang → Pesanan SKU"
      >
        <EmptyState
          icon="analytics"
          title={t('Data funnel Product List belum tersedia')}
          text={t(
            'Metrik funnel non-unik (Impresi, Klik, Tambah ke Keranjang, Pesanan SKU) dan metrik unik (Impresi Unik, Klik Unik, Pembeli ATC Unik) memerlukan laporan Product List.',
          )}
        />
      </SectionCard>
    );
  }

  const nonUniqueStages = [
    { name: 'Impresi produk', value: funnel.impressions || 0, color: COLORS.gold },
    { name: 'Klik produk', value: funnel.clicks || 0, color: COLORS.goldDark },
    { name: 'Tambah ke keranjang', value: funnel.atc || 0, color: COLORS.brown },
    { name: 'Pesanan SKU', value: funnel.skuOrders || 0, color: COLORS.success },
  ];

  const uniqueStages = [
    {
      name: 'Impresi produk unik',
      value: funnel.uniqueImpressions || 0,
      color: COLORS.gold,
    },
    { name: 'Klik unik', value: funnel.uniqueClicks || 0, color: COLORS.goldDark },
    { name: 'Pembeli ATC unik', value: funnel.uniqueAtcBuyers || 0, color: COLORS.brown },
  ];

  const hasUniqueData = uniqueStages.some((s) => s.value > 0);

  return (
    <>
      <div className="row g-3 mb-4">
        <div className="col-12 col-sm-6 col-xl-3">
          <StatCard
            label="Impresi Produk"
            value={formatNumber(funnel.impressions || 0)}
          />
        </div>
        <div className="col-12 col-sm-6 col-xl-3">
          <StatCard
            label="Klik Produk"
            value={formatNumber(funnel.clicks || 0)}
            hint={`CTR tertimbang ${formatRate(funnel.ctr)}`}
          />
        </div>
        <div className="col-12 col-sm-6 col-xl-3">
          <StatCard
            label="Tambah ke Keranjang"
            value={formatNumber(funnel.atc || 0)}
            hint={`ATC rate tertimbang ${formatRate(funnel.atcRate)}`}
          />
        </div>
        <div className="col-12 col-sm-6 col-xl-3">
          <StatCard
            label="Pesanan SKU"
            value={formatNumber(funnel.skuOrders || 0)}
            hint={`CTOR tertimbang ${formatRate(funnel.ctor)}`}
          />
        </div>
      </div>

      {/* 06_funnel_non_unik & 07_funnel_unik */}
      <div className="row g-3 mb-4">
        <div className="col-lg-6">
          <SectionCard
            id="funnel-non-unique-chart"
            className="h-100"
            title="Marketing Funnel - Metrik Non-Unik"
            subtitle="Agregat jumlah impresi, klik, ATC, dan pesanan SKU dari sumber"
          >
            <HBars
              data={nonUniqueStages}
              valueKey="value"
              label="Jumlah"
              money={false}
              valueFormatter={(v) => formatNumber(v)}
            />
          </SectionCard>
        </div>
        <div className="col-lg-6">
          <SectionCard
            id="funnel-unique-chart"
            className="h-100"
            title="Marketing Funnel - Metrik Unik"
            subtitle="Tidak ada tahap Unique Order ID pada struktur Product List"
          >
            {hasUniqueData ? (
              <HBars
                data={uniqueStages}
                valueKey="value"
                label="Pengguna / Unik"
                money={false}
                valueFormatter={(v) => formatNumber(v)}
              />
            ) : (
              <EmptyState
                compact
                icon="analytics"
                title="Metrik unik tidak tersedia pada report ini."
              />
            )}
          </SectionCard>
        </div>
      </div>

      <SectionCard
        id="funnel-unique-split"
        title={t('Pemisahan Metrik Non-Unik vs Unik')}
        subtitle={t('Denominator unik dan non-unik tidak dicampur.')}
      >
        <div className="table-responsive gh-scroll" tabIndex={0}>
          <table className="table gh-table mb-0">
            <thead>
              <tr>
                <th scope="col">
                  {t('Tahap Funnel')}
                  <InfoTip text={getFeatureHelp(t('Tahap Funnel'))} />
                </th>
                <th scope="col" className="text-end">
                  {t('Metrik Non-Unik')}
                  <InfoTip text={getFeatureHelp(t('Metrik Non-Unik'))} align="end" />
                </th>
                <th scope="col" className="text-end">
                  {t('Metrik Unik')}
                  <InfoTip text={getFeatureHelp(t('Metrik Unik'))} align="end" />
                </th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">Impresi</th>
                <td className="text-end">{formatNumber(funnel.impressions || 0)}</td>
                <td className="text-end">
                  {formatNumber(funnel.uniqueImpressions || 0)}
                </td>
              </tr>
              <tr>
                <th scope="row">Klik (CTR tertimbang)</th>
                <td className="text-end">
                  {formatNumber(funnel.clicks || 0)} ({formatRate(funnel.ctr)})
                </td>
                <td className="text-end">
                  {formatNumber(funnel.uniqueClicks || 0)} ({formatRate(funnel.uniqueCtr)}
                  )
                </td>
              </tr>
              <tr>
                <th scope="row">Tambah ke Keranjang (ATC Rate)</th>
                <td className="text-end">
                  {formatNumber(funnel.atc || 0)} ({formatRate(funnel.atcRate)})
                </td>
                <td className="text-end">
                  {formatNumber(funnel.uniqueAtcBuyers || 0)} (
                  {formatRate(funnel.uniqueAtcRate)})
                </td>
              </tr>
              <tr>
                <th scope="row">Pesanan (CTOR tertimbang)</th>
                <td className="text-end">
                  {formatNumber(funnel.skuOrders || 0)} Pesanan SKU (
                  {formatRate(funnel.ctor)})
                </td>
                <td className="text-end text-muted-gh">Tidak tersedia di Product List</td>
              </tr>
            </tbody>
          </table>
        </div>
      </SectionCard>
    </>
  );
}
