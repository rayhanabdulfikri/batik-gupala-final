import EmptyState from '../EmptyState.jsx';
import SectionCard from '../SectionCard.jsx';
import StatCard from '../StatCard.jsx';
import { HBars } from '../Charts.jsx';
import { useLanguage } from '../../contexts/LanguageContext.jsx';
import { formatNumber, formatPercent, formatRupiah } from '../../utils/format.js';

function ChannelSummaryCard({ id, title, badge, metrics }) {
  return (
    <SectionCard id={id} className="h-100" title={title} titleBadge={badge}>
      <dl className="row g-2 mb-0 gh-text-secondary">
        {metrics.map((m) => (
          <div className="col-6" key={m.label}>
            <dt className="fw-normal text-muted-gh">{m.label}</dt>
            <dd className="mb-0 fw-semibold">{m.value}</dd>
          </div>
        ))}
      </dl>
    </SectionCard>
  );
}

const formatRate = (v) => (v === null || v === undefined ? 'N/A' : formatPercent(v, 2));

export default function ChannelPerformanceTab({ productList, attribution }) {
  const { t } = useLanguage();
  const channels = productList?.channels;
  const storeTab = productList?.storeTab;

  const mainChannelList = channels
    ? [
        {
          key: 'sellerLive',
          name: 'LIVE Penjual',
          color: '#E09F1F',
          ...channels.sellerLive,
        },
        {
          key: 'sellerVideo',
          name: 'Video Penjual',
          color: '#8B5B0A',
          ...channels.sellerVideo,
        },
        {
          key: 'creatorAffiliate',
          name: 'Kreator / Afiliasi',
          color: '#885134',
          ...channels.creatorAffiliate,
        },
        {
          key: 'productCards',
          name: 'Kartu Produk',
          color: '#B9B3A6',
          ...channels.productCards,
        },
      ]
    : [];

  return (
    <>
      {!channels ? (
        <SectionCard
          id="pl-channels-empty"
          className="mb-4"
          title={t('Performa Kanal Pemasaran (Product List)')}
          subtitle={t(
            'LIVE Penjual · Video Penjual · Kreator / Afiliasi · Kartu Produk · Store Tab',
          )}
        >
          <EmptyState
            icon="analytics"
            title={t('Data kanal Product List belum tersedia')}
            text={t(
              'Empat kanal utama (LIVE Penjual, Video Penjual, Kreator / Afiliasi, Kartu Produk) dan sumber terpisah Store Tab (AQ:AX) akan ditampilkan setelah laporan Product List diimpor.',
            )}
          />
        </SectionCard>
      ) : (
        <>
          <div className="row g-3 mb-4">
            <div className="col-12 col-md-6">
              <ChannelSummaryCard
                id="ch-seller-live"
                title="LIVE Penjual"
                metrics={[
                  {
                    label: 'GMV (Kolom E)',
                    value: formatRupiah(channels.sellerLive.gmv || 0),
                  },
                  {
                    label: 'Perolehan GMV (AY)',
                    value: formatRupiah(channels.sellerLive.reportedGmv || 0),
                  },
                  {
                    label: 'Attributed Orders',
                    value: formatNumber(channels.sellerLive.attributedOrders || 0),
                  },
                  {
                    label: 'SKU Orders',
                    value: formatNumber(channels.sellerLive.skuOrders || 0),
                  },
                  {
                    label: 'Units Sold',
                    value: formatNumber(channels.sellerLive.unitsSold || 0),
                  },
                  {
                    label: 'Impressions',
                    value: formatNumber(channels.sellerLive.impressions || 0),
                  },
                  {
                    label: 'Clicks',
                    value: formatNumber(channels.sellerLive.clicks || 0),
                  },
                  { label: 'CTR Tertimbang', value: formatRate(channels.sellerLive.ctr) },
                  {
                    label: 'ATC Rate Tertimbang',
                    value: formatRate(channels.sellerLive.atcRate),
                  },
                  {
                    label: 'CTOR Tertimbang',
                    value: formatRate(channels.sellerLive.ctor),
                  },
                ]}
              />
            </div>
            <div className="col-12 col-md-6">
              <ChannelSummaryCard
                id="ch-seller-video"
                title="Video Penjual"
                metrics={[
                  {
                    label: 'GMV (Kolom H)',
                    value: formatRupiah(channels.sellerVideo.gmv || 0),
                  },
                  {
                    label: 'Perolehan GMV (BX)',
                    value: formatRupiah(channels.sellerVideo.reportedGmv || 0),
                  },
                  {
                    label: 'Attributed Orders',
                    value: formatNumber(channels.sellerVideo.attributedOrders || 0),
                  },
                  {
                    label: 'SKU Orders',
                    value: formatNumber(channels.sellerVideo.skuOrders || 0),
                  },
                  {
                    label: 'Units Sold',
                    value: formatNumber(channels.sellerVideo.unitsSold || 0),
                  },
                  {
                    label: 'Impressions',
                    value: formatNumber(channels.sellerVideo.impressions || 0),
                  },
                  {
                    label: 'Clicks',
                    value: formatNumber(channels.sellerVideo.clicks || 0),
                  },
                  {
                    label: 'CTR Tertimbang',
                    value: formatRate(channels.sellerVideo.ctr),
                  },
                  {
                    label: 'ATC Rate Tertimbang',
                    value: formatRate(channels.sellerVideo.atcRate),
                  },
                  {
                    label: 'CTOR Tertimbang',
                    value: formatRate(channels.sellerVideo.ctor),
                  },
                ]}
              />
            </div>
            <div className="col-12 col-md-6">
              <ChannelSummaryCard
                id="ch-creators"
                title="Kreator / Afiliasi"
                metrics={[
                  {
                    label: 'GMV (Kolom K)',
                    value: formatRupiah(channels.creatorAffiliate.gmv || 0),
                  },
                  {
                    label: 'LIVE GMV (CX)',
                    value: formatRupiah(channels.creatorAffiliate.liveGmv || 0),
                  },
                  {
                    label: 'Video GMV (DA)',
                    value: formatRupiah(channels.creatorAffiliate.videoGmv || 0),
                  },
                  {
                    label: 'Attributed Orders',
                    value: formatNumber(channels.creatorAffiliate.attributedOrders || 0),
                  },
                  {
                    label: 'SKU Orders',
                    value: formatNumber(channels.creatorAffiliate.skuOrders || 0),
                  },
                  {
                    label: 'Units Sold',
                    value: formatNumber(channels.creatorAffiliate.unitsSold || 0),
                  },
                  {
                    label: 'Impressions',
                    value: formatNumber(channels.creatorAffiliate.impressions || 0),
                  },
                  {
                    label: 'Clicks',
                    value: formatNumber(channels.creatorAffiliate.clicks || 0),
                  },
                  {
                    label: 'CTR Tertimbang',
                    value: formatRate(channels.creatorAffiliate.ctr),
                  },
                  {
                    label: 'CTOR Tertimbang',
                    value: formatRate(channels.creatorAffiliate.ctor),
                  },
                ]}
              />
            </div>
            <div className="col-12 col-md-6">
              <ChannelSummaryCard
                id="ch-product-cards"
                title="Kartu Produk"
                metrics={[
                  {
                    label: 'GMV (Kolom R)',
                    value: formatRupiah(channels.productCards.gmv || 0),
                  },
                  {
                    label: 'Perolehan GMV (EV)',
                    value: formatRupiah(channels.productCards.reportedGmv || 0),
                  },
                  {
                    label: 'Attributed Orders',
                    value: formatNumber(channels.productCards.attributedOrders || 0),
                  },
                  {
                    label: 'SKU Orders',
                    value: formatNumber(channels.productCards.skuOrders || 0),
                  },
                  {
                    label: 'Units Sold',
                    value: formatNumber(channels.productCards.unitsSold || 0),
                  },
                  {
                    label: 'Impressions',
                    value: formatNumber(channels.productCards.impressions || 0),
                  },
                  {
                    label: 'Clicks',
                    value: formatNumber(channels.productCards.clicks || 0),
                  },
                  {
                    label: 'CTR Tertimbang',
                    value: formatRate(channels.productCards.ctr),
                  },
                  {
                    label: 'ATC Rate Tertimbang',
                    value: formatRate(channels.productCards.atcRate),
                  },
                  {
                    label: 'CTOR Tertimbang',
                    value: formatRate(channels.productCards.ctor),
                  },
                ]}
              />
            </div>
          </div>

          {/* 02_gmv_per_kanal, 08_klik_per_kanal, 09_pesanan_sku_per_kanal, 12_ctr_per_kanal, 13_ctor_per_kanal */}
          <div className="row g-3 mb-4">
            <div className="col-lg-6">
              <SectionCard
                id="cmp-ch-gmv"
                title="Kontribusi GMV berdasarkan Kanal Utama"
                subtitle="Rekonsiliasi D = E + H + K + R"
              >
                <HBars data={mainChannelList} valueKey="gmv" label="GMV" money />
              </SectionCard>
            </div>
            <div className="col-lg-6">
              <SectionCard
                id="cmp-ch-clicks"
                title="Klik Produk berdasarkan Kanal"
                subtitle="Satuan klik non-unik per kanal"
              >
                <HBars
                  data={mainChannelList}
                  valueKey="clicks"
                  label="Klik Produk"
                  money={false}
                  valueFormatter={(v) => formatNumber(v)}
                />
              </SectionCard>
            </div>
            <div className="col-lg-4">
              <SectionCard
                id="cmp-ch-sku-orders"
                title="Pesanan SKU Teratribusi per Kanal"
                subtitle="Grain pesanan SKU, bukan Order ID unik"
              >
                <HBars
                  data={mainChannelList}
                  valueKey="skuOrders"
                  label="Pesanan SKU"
                  money={false}
                  valueFormatter={(v) => formatNumber(v)}
                />
              </SectionCard>
            </div>
            <div className="col-lg-4">
              <SectionCard
                id="cmp-ch-ctr"
                title="CTR Tertimbang per Kanal (%)"
                subtitle="Total Klik / Total Impresi per kanal"
              >
                <HBars
                  data={mainChannelList.map((c) => ({ ...c, ctr: c.ctr ?? 0 }))}
                  valueKey="ctr"
                  label="CTR Tertimbang"
                  money={false}
                  tickFormatter={(v) => formatPercent(v, 1)}
                  valueFormatter={(v) => formatPercent(v, 2)}
                />
              </SectionCard>
            </div>
            <div className="col-lg-4">
              <SectionCard
                id="cmp-ch-ctor"
                title="CTOR Tertimbang per Kanal (%)"
                subtitle="Total Pesanan SKU / Total Klik per kanal"
              >
                <HBars
                  data={mainChannelList.map((c) => ({ ...c, ctor: c.ctor ?? 0 }))}
                  valueKey="ctor"
                  label="CTOR Tertimbang"
                  money={false}
                  tickFormatter={(v) => formatPercent(v, 1)}
                  valueFormatter={(v) => formatPercent(v, 2)}
                />
              </SectionCard>
            </div>
          </div>

          {storeTab && (
            <SectionCard
              id="store-tab-separate"
              className="mb-4"
              title="Store Tab (AQ:AX) — Sumber Terpisah"
              subtitle={t(
                'Tidak dijumlahkan ke empat grup GMV utama (D = E + H + K + R).',
              )}
              titleBadge={<span className="gh-badge gh-badge-neutral">AQ:AX</span>}
            >
              <div className="row g-3">
                <div className="col-6 col-md-3">
                  <StatCard
                    label="Store Tab GMV"
                    value={formatRupiah(storeTab.gmv || 0)}
                  />
                </div>
                <div className="col-6 col-md-3">
                  <StatCard
                    label="Units Sold"
                    value={formatNumber(storeTab.unitsSold || 0)}
                  />
                </div>
                <div className="col-6 col-md-3">
                  <StatCard
                    label="Impressions / Clicks"
                    value={formatNumber(storeTab.impressions || 0)}
                    hint={`${formatNumber(storeTab.clicks || 0)} clicks (${formatNumber(storeTab.uniqueClicks || 0)} unik)`}
                  />
                </div>
                <div className="col-6 col-md-3">
                  <StatCard
                    label="CTR Tab Toko"
                    value={formatRate(storeTab.ctr)}
                    hint={`Est. pembeli ${formatNumber(storeTab.estBuyers || 0)}`}
                  />
                </div>
              </div>
            </SectionCard>
          )}
        </>
      )}

      <SectionCard
        id="order-channel-attribution"
        title={t('Atribusi Transaksi berdasarkan Order Channel (Semua Pesanan)')}
        subtitle={t(
          'Dihitung dari data transaksi Semua Pesanan. Satu Order ID dapat memiliki SKU dari beberapa kanal sehingga total per kanal tidak dijumlahkan ulang sebagai total order marketplace.',
        )}
      >
        <div className="row g-3 mb-3">
          <div className="col-12 col-sm-6 col-lg-4">
            <StatCard
              label={t('Total Order ID Unik')}
              value={formatNumber(attribution.totalUniqueOrders)}
              hint={t('Tanpa penghitungan ganda')}
            />
          </div>
          <div className="col-12 col-sm-6 col-lg-4">
            <StatCard
              label={t('Order Multi-Kanal (Overlap)')}
              value={formatNumber(attribution.multiChannelOrders)}
              hint={t('Order ID dengan SKU > 1 Order Channel')}
            />
          </div>
          <div className="col-12 col-sm-6 col-lg-4">
            <StatCard
              label={t('Jumlah Order Channel')}
              value={formatNumber(attribution.byChannel.length)}
              hint={t('Berbeda dari Purchase Channel Product List')}
            />
          </div>
        </div>

        <div className="row g-3">
          <div className="col-lg-6">
            <HBars
              data={attribution.byChannel}
              valueKey="orders"
              label={t('Order ID Unik per Order Channel')}
              money={false}
              valueFormatter={(v) => formatNumber(v)}
            />
          </div>
          <div className="col-lg-6">
            <HBars
              data={attribution.byChannel}
              valueKey="units"
              label={t('Unit Terjual per Order Channel')}
              money={false}
              valueFormatter={(v) => formatNumber(v)}
            />
          </div>
        </div>

        {attribution.overlaps.length > 0 && (
          <div className="mt-3 pt-3 border-top">
            <h3 className="gh-label mb-2">
              {t('Kombinasi Overlap Kanal pada Order ID')}
            </h3>
            <div className="d-flex flex-wrap gap-2">
              {attribution.overlaps.map((item) => (
                <span key={item.pair} className="gh-badge gh-badge-gold">
                  {item.pair}: {formatNumber(item.orders)} order
                </span>
              ))}
            </div>
          </div>
        )}
      </SectionCard>
    </>
  );
}
