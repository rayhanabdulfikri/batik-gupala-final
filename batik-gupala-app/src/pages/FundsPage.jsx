import { lazy } from 'react';
import TabbedPage from '../components/TabbedPage.jsx';

const ReceivablesContent = lazy(() =>
  import('./ReceivablesPage.jsx').then((module) => ({
    default: module.ReceivablesContent,
  })),
);
const WithdrawalsContent = lazy(() =>
  import('./WithdrawalsPage.jsx').then((module) => ({
    default: module.WithdrawalsContent,
  })),
);
const AdvertisingContent = lazy(() =>
  import('./AdvertisingPage.jsx').then((module) => ({
    default: module.AdvertisingContent,
  })),
);

const fundTabs = [
  {
    id: 'receivables',
    label: 'Piutang',
    description:
      'Pemantauan pesanan yang masih menjadi piutang, umur piutang, dan rekonsiliasi Status Pembayaran.',
    Content: ReceivablesContent,
  },
  {
    id: 'withdrawals',
    label: 'Penarikan & Settlement',
    description:
      'Pemantauan dana masuk ke saldo TikTok (Earnings) dan penarikan ke rekening bank (Withdrawal).',
    Content: WithdrawalsContent,
  },
  {
    id: 'advertising',
    label: 'Biaya Iklan',
    description:
      'Riwayat invoice biaya iklan TikTok Shop, biaya harian, dan rincian pajak untuk menghitung ROAS dan Cost/Product.',
    Content: AdvertisingContent,
  },
];

export default function FundsPage() {
  // Ketiga tab membaca /api/funds/*, bukan data di browser.
  return (
    <TabbedPage
      title="Dana TikTok"
      tabs={fundTabs}
      tabsLabel="Tab Dana TikTok"
      requireLocalData={false}
    />
  );
}
