import ModalDialog from './ModalDialog.jsx';
import { useLanguage } from '../contexts/LanguageContext.jsx';

const guideSteps = [
  {
    title: 'Siapkan file dari TikTok Shop',
    text: 'Unduh tiga ekspor: Semua pesanan, Pendapatan, dan Status pembayaran (format .xlsx atau .csv).',
  },
  {
    title: 'Impor di menu Impor Data',
    text: 'Seret file ke area unggah. Baris yang tidak valid ditolak dan alasannya ditampilkan; impor ulang tidak menggandakan data.',
  },
  {
    title: 'Isi HPP di menu Produk',
    text: 'HPP per produk dibutuhkan agar laba kotor dan margin akurat. Indikator tanpa data tampil “belum tersedia”.',
  },
  {
    title: 'Baca dashboard sesuai periode',
    text: 'Ubah periode di bagian atas. Revenue dibandingkan otomatis dengan periode pembanding.',
  },
  {
    title: 'Unduh laporan',
    text: 'Menu Laporan Keuangan menyediakan cetak/simpan PDF, Excel, dan CSV sesuai periode yang dipilih.',
  },
];

export default function HelpGuideModal({ open, onClose }) {
  const { t } = useLanguage();
  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={t('Panduan singkat')}
      subtitle={t('Lima langkah memakai Gupala Business Hub')}
      footer={
        <button type="button" className="btn btn-gold" onClick={onClose}>
          {t('Mengerti')}
        </button>
      }
    >
      <ol className="list-unstyled d-grid gap-3 mb-0">
        {guideSteps.map((step, index) => (
          <li key={step.title} className="d-flex gap-3">
            <span className="gh-step-number">{index + 1}</span>
            <div>
              <strong>{t(step.title)}</strong>
              <p className="gh-text-secondary text-muted-gh mb-0">{t(step.text)}</p>
            </div>
          </li>
        ))}
      </ol>
    </ModalDialog>
  );
}
