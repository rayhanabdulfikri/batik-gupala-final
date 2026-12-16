import DataTable from '../DataTable.jsx';
import EmptyState from '../EmptyState.jsx';
import SectionCard from '../SectionCard.jsx';
import StatCard from '../StatCard.jsx';
import { COLORS, HBars } from '../Charts.jsx';
import { useLanguage } from '../../contexts/LanguageContext.jsx';
import { formatNumber, formatRupiah } from '../../utils/format.js';

const shortLabel = (name = '') => {
  const words = String(name).trim().split(/\s+/).filter(Boolean);
  if (words.length <= 3) {
    return words.join(' ');
  }
  return `${words.slice(0, 3).join(' ')}...`;
};

export default function CreatorPerformanceTab({ productList, attribution }) {
  const { t } = useLanguage();
  const creatorAgg = productList?.channels?.creatorAffiliate;
  const products = productList?.products || [];
  const hasTransactionCreators = attribution?.hasCreatorHandles;

  const topCreatorProducts = [...products]
    .filter((p) => (p.creatorGmv || 0) > 0)
    .sort((a, b) => (b.creatorGmv || 0) - (a.creatorGmv || 0))
    .slice(0, 10)
    .map((p) => ({
      name: shortLabel(p.name),
      fullName: p.name,
      value: p.creatorGmv || 0,
    }));

  const creatorColumns = [
    {
      key: 'handle',
      header: 'Creator Handle',
      render: (row) => <strong>{row.handle}</strong>,
    },
    {
      key: 'orders',
      header: 'Attributed Orders',
      align: 'end',
      render: (row) => formatNumber(row.orders),
    },
    {
      key: 'skuOrders',
      header: 'SKU Orders',
      align: 'end',
      render: (row) => formatNumber(row.skuOrders),
    },
    {
      key: 'units',
      header: 'Units Sold',
      align: 'end',
      render: (row) => formatNumber(row.units),
    },
  ];

  return (
    <>
      {!creatorAgg ? (
        <SectionCard
          id="pl-creator-empty"
          className="mb-4"
          title={t('Ringkasan Kreator / Afiliasi (Product List)')}
          subtitle={t(
            'Agregat Creator GMV, LIVE vs Video GMV, dan aktivitas konten kreator',
          )}
        >
          <EmptyState
            icon="users"
            title={t('Data agregat kreator Product List belum tersedia')}
            text={t(
              'Metrik agregat Creator / Affiliate (CW:EU) akan ditampilkan setelah laporan Product List diimpor. GMV individual per kreator tidak dikarang bila sumber tidak menyediakannya.',
            )}
          />
        </SectionCard>
      ) : (
        <>
          <div className="row g-3 mb-4">
            <div className="col-12 col-sm-6 col-xl-3">
              <StatCard
                label="GMV Kreator / Afiliasi"
                value={formatRupiah(creatorAgg.gmv || 0)}
              />
            </div>
            <div className="col-12 col-sm-6 col-xl-3">
              <StatCard
                label="LIVE GMV (Kreator)"
                value={formatRupiah(creatorAgg.liveGmv || 0)}
              />
            </div>
            <div className="col-12 col-sm-6 col-xl-3">
              <StatCard
                label="Video GMV (Kreator)"
                value={formatRupiah(creatorAgg.videoGmv || 0)}
              />
            </div>
            <div className="col-12 col-sm-6 col-xl-3">
              <StatCard
                label="Aktivitas Konten Kreator"
                value={formatNumber(creatorAgg.dailyCreators || 0)}
                hint={`${formatNumber(creatorAgg.newLive || 0)} LIVE · ${formatNumber(creatorAgg.newVideo || 0)} Video`}
              />
            </div>
          </div>

          <div className="row g-3 mb-4">
            <div className="col-lg-6">
              <SectionCard
                id="creator-live-video"
                className="h-100"
                title="LIVE vs Video GMV (Kreator)"
              >
                <HBars
                  data={[
                    {
                      name: 'LIVE GMV',
                      value: creatorAgg.liveGmv || 0,
                      color: COLORS.gold,
                    },
                    {
                      name: 'Video GMV',
                      value: creatorAgg.videoGmv || 0,
                      color: COLORS.brown,
                    },
                  ]}
                  valueKey="value"
                  label="GMV"
                  money
                />
              </SectionCard>
            </div>
            <div className="col-lg-6">
              <SectionCard
                id="creator-activity"
                className="h-100"
                title="Aktivitas Konten Kreator"
              >
                <HBars
                  data={[
                    {
                      name: 'LIVE Baru',
                      value: creatorAgg.newLive || 0,
                      color: COLORS.gold,
                    },
                    {
                      name: 'Video Baru',
                      value: creatorAgg.newVideo || 0,
                      color: COLORS.brown,
                    },
                  ]}
                  valueKey="value"
                  label={t('Jumlah konten')}
                  money={false}
                  valueFormatter={(v) => formatNumber(v)}
                />
              </SectionCard>
            </div>
          </div>

          {/* 11_top10_gmv_kreator_per_produk */}
          <SectionCard
            id="top-creator-gmv-products"
            className="mb-4"
            title="Top 10 Produk berdasarkan GMV Kreator/Afiliasi"
            subtitle="Agregat GMV afiliasi per produk (kolom K); Product List tidak menyediakan daftar Creator Handle individual"
          >
            <HBars
              data={topCreatorProducts}
              valueKey="value"
              label="GMV Kreator"
              money
              barColor={COLORS.brown}
              height={320}
            />
          </SectionCard>
        </>
      )}

      <SectionCard
        id="creator-orders"
        flush
        title={t('Atribusi Creator Handle (Semua Pesanan)')}
        subtitle={t('Dihitung dari field Creator Handle pada transaksi Semua Pesanan')}
      >
        {hasTransactionCreators ? (
          <DataTable
            caption={t('Peringkat kreator berdasarkan transaksi Semua Pesanan')}
            columns={creatorColumns}
            rows={attribution.byCreator}
            rowKey="handle"
            pageSize={10}
          />
        ) : (
          <div className="p-3 p-md-4 pt-0 pt-md-0">
            <EmptyState
              compact
              icon="users"
              title={t('Field Creator Handle belum tersedia di data Semua Pesanan')}
              text={t(
                'Data transaksi saat ini belum menyertakan kolom Creator Handle sehingga atribusi kreator per pesanan belum dapat ditampilkan.',
              )}
            />
          </div>
        )}
      </SectionCard>
    </>
  );
}
