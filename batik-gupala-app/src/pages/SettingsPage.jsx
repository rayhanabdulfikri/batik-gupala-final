import { useRef, useState } from 'react';
import Avatar from '../components/Avatar.jsx';
import FormField from '../components/FormField.jsx';
import Icon from '../components/Icons.jsx';
import PageHeader from '../components/PageHeader.jsx';
import ModalDialog from '../components/ModalDialog.jsx';
import SectionCard from '../components/SectionCard.jsx';
import { useAuth } from '../contexts/AuthContext.jsx';
import { useData } from '../contexts/DataContext.jsx';
import { useLanguage } from '../contexts/LanguageContext.jsx';
import { useUI } from '../contexts/UIContext.jsx';
import useDocumentTitle from '../hooks/useDocumentTitle.js';
import { simulateLatency } from '../services/api.js';
import { resizeAvatar } from '../utils/avatar.js';

const currencyOptions = [
  { value: 'IDR', label: 'Rupiah Indonesia (IDR)' },
  { value: 'USD', label: 'US Dollar (USD)' },
];

const timezoneOptions = [
  { value: 'Asia/Jakarta', label: 'Asia/Jakarta (WIB)' },
  { value: 'Asia/Makassar', label: 'Asia/Makassar (WITA)' },
  { value: 'Asia/Jayapura', label: 'Asia/Jayapura (WIT)' },
  { value: 'UTC', label: 'UTC' },
];

const preferenceList = [
  {
    key: 'dailySummary',
    title: 'Ringkasan harian',
    text: 'Kirim ringkasan penjualan setiap pagi (aktif setelah Back-End siap).',
  },
  {
    key: 'importAlert',
    title: 'Peringatan impor',
    text: 'Beri tahu bila impor data gagal atau sebagian ditolak.',
  },
  {
    key: 'lowHppAlert',
    title: 'Pengingat HPP',
    text: 'Ingatkan bila ada produk tanpa HPP.',
  },
];

function AccountSection() {
  const { t } = useLanguage();
  const { notify } = useUI();
  const { user } = useAuth();
  const { users, saveUser } = useData();
  const fileInputRef = useRef(null);
  const [name, setName] = useState(user.name);
  const [email, setEmail] = useState(user.email);
  const canEditEmail = user.role === 'Executive';
  const [nameError, setNameError] = useState('');
  const [passwords, setPasswords] = useState({ current: '', next: '' });

  const handlePhotoChange = async (event) => {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) {
      return;
    }
    try {
      const avatar = await resizeAvatar(file);
      saveUser({ id: user.id, avatar });
      notify('success', t('Foto profil diperbarui'));
    } catch (error) {
      notify('danger', t('Foto belum dapat dipakai'), t(error.message));
    }
  };

  const handleRemovePhoto = () => {
    saveUser({ id: user.id, avatar: null });
    notify('success', t('Foto profil dihapus'));
  };

  const handleSaveName = (event) => {
    event.preventDefault();
    if (name.trim().length < 3) {
      setNameError(t('Nama minimal 3 karakter.'));
      return;
    }
    setNameError('');
    if (canEditEmail && !/^\S+@\S+\.\S+$/.test(email)) {
      setNameError(t('Masukkan email yang valid.'));
      return;
    }
    saveUser({
      id: user.id,
      name: name.trim(),
      ...(canEditEmail ? { email: email.trim() } : {}),
    });
    notify(
      'success',
      t('Perubahan tersimpan'),
      t('Nama dan foto tersinkron di seluruh aplikasi.'),
    );
  };

  const handleChangePassword = (event) => {
    event.preventDefault();
    const account = users.find((item) => item.id === user.id);
    if (account.password !== passwords.current) {
      notify('danger', t('Kata sandi lama salah'));
      return;
    }
    if (passwords.next.length < 8) {
      notify('danger', t('Kata sandi baru terlalu pendek'), t('Minimal 8 karakter.'));
      return;
    }
    saveUser({ id: user.id, password: passwords.next });
    setPasswords({ current: '', next: '' });
    notify('success', t('Kata sandi diperbarui'));
  };

  return (
    <SectionCard
      id="account"
      title={t('Akun saya')}
      subtitle={t('Nama dan foto profil tampil di topbar dan daftar tim.')}
    >
      <div className="d-flex flex-wrap align-items-center gap-3 mb-4">
        <Avatar user={user} size={72} />
        <div>
          <div className="d-flex flex-wrap gap-2">
            <button
              type="button"
              className="btn btn-outline-secondary btn-sm gh-icon-text"
              onClick={() => fileInputRef.current?.click()}
            >
              <Icon name="camera" size={16} /> {t('Ganti foto')}
            </button>
            {user.avatar && (
              <button
                type="button"
                className="btn btn-outline-danger btn-sm"
                onClick={handleRemovePhoto}
              >
                {t('Hapus foto')}
              </button>
            )}
          </div>
          <p className="gh-text-secondary text-muted-gh mb-0 mt-2">
            {t('JPG, PNG, atau WebP. Maksimal 5 MB.')}
          </p>
          <input
            ref={fileInputRef}
            id="profile-photo"
            name="profilePhoto"
            type="file"
            accept="image/*"
            hidden
            onChange={handlePhotoChange}
            aria-label={t('Unggah foto profil')}
          />
        </div>
      </div>

      <form onSubmit={handleSaveName} noValidate>
        <FormField
          label={t('Nama lengkap')}
          name="fullName"
          autoComplete="name"
          value={name}
          error={nameError}
          onChange={(event) => setName(event.target.value)}
        />
        <FormField
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          value={email}
          readOnly={!canEditEmail}
          hint={canEditEmail ? undefined : t('Email diatur oleh Executive.')}
          onChange={(event) => setEmail(event.target.value)}
        />
        <button type="submit" className="btn btn-gold">
          {t('Simpan perubahan')}
        </button>
      </form>

      <hr className="my-4" />
      <h3 className="gh-section-title">{t('Ganti kata sandi')}</h3>
      <form onSubmit={handleChangePassword}>
        <FormField
          type="password"
          label={t('Kata sandi lama')}
          name="currentPassword"
          autoComplete="current-password"
          value={passwords.current}
          onChange={(event) =>
            setPasswords({ ...passwords, current: event.target.value })
          }
        />
        <FormField
          type="password"
          label={t('Kata sandi baru')}
          name="newPassword"
          autoComplete="new-password"
          hint={t('Minimal 8 karakter')}
          value={passwords.next}
          onChange={(event) => setPasswords({ ...passwords, next: event.target.value })}
        />
        <button
          type="submit"
          className="btn btn-outline-secondary"
          disabled={!passwords.current || !passwords.next}
        >
          {t('Perbarui kata sandi')}
        </button>
      </form>
    </SectionCard>
  );
}

function BusinessSection() {
  const { t } = useLanguage();
  const { notify } = useUI();
  const { profile, updateProfile } = useData();
  const [form, setForm] = useState(profile);
  const [errors, setErrors] = useState({});
  const [isSaving, setIsSaving] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    const nextErrors = {};
    if (!form.businessName.trim()) {
      nextErrors.businessName = t('Nama bisnis wajib diisi.');
    }
    if (!/^\S+@\S+\.\S+$/.test(form.email)) {
      nextErrors.email = t('Email tidak valid.');
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      notify('danger', t('Perubahan belum tersimpan'), t('Periksa kolom yang ditandai.'));
      return;
    }
    setIsSaving(true);
    await simulateLatency(400);
    updateProfile(form);
    setIsSaving(false);
    notify('success', t('Perubahan tersimpan'), t('Profil bisnis diperbarui.'));
  };

  return (
    <SectionCard
      id="business"
      title={t('Profil bisnis')}
      subtitle={t('Informasi ini dipakai pada laporan dan dokumen toko.')}
    >
      <form onSubmit={handleSubmit} noValidate>
        <div className="row">
          <div className="col-md-6">
            <FormField
              label={t('Nama bisnis')}
              name="businessName"
              value={form.businessName}
              error={errors.businessName}
              onChange={(event) => setForm({ ...form, businessName: event.target.value })}
            />
          </div>
          <div className="col-md-6">
            <FormField
              label={t('Akun TikTok Shop')}
              name="shopHandle"
              value={form.shopHandle}
              onChange={(event) => setForm({ ...form, shopHandle: event.target.value })}
            />
          </div>
          <div className="col-12">
            <FormField
              label="Tagline"
              name="tagline"
              value={form.tagline}
              onChange={(event) => setForm({ ...form, tagline: event.target.value })}
            />
          </div>
          <div className="col-md-6">
            <FormField
              type="email"
              label={t('Email bisnis')}
              name="businessEmail"
              value={form.email}
              error={errors.email}
              onChange={(event) => setForm({ ...form, email: event.target.value })}
            />
          </div>
          <div className="col-md-6">
            <FormField
              type="tel"
              label={t('Telepon')}
              name="phone"
              autoComplete="tel"
              value={form.phone}
              onChange={(event) => setForm({ ...form, phone: event.target.value })}
            />
          </div>
        </div>
        <button type="submit" className="btn btn-gold" disabled={isSaving}>
          {isSaving ? t('Menyimpan...') : t('Simpan perubahan')}
        </button>
      </form>
    </SectionCard>
  );
}

function PreferenceSection() {
  const { t } = useLanguage();
  const { notify } = useUI();
  const { prefs, updatePrefs } = useData();
  const [isSecurityOpen, setIsSecurityOpen] = useState(false);
  const detectedZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const isTwoFactorOn = Boolean(prefs.twoFactor);

  const handleSelect = (key, value) => {
    updatePrefs({ ...prefs, [key]: value });
    notify('success', t('Preferensi disimpan'));
  };

  const toggleTwoFactor = () => {
    updatePrefs({ ...prefs, twoFactor: !isTwoFactorOn });
    setIsSecurityOpen(false);
    notify('success', t('Preferensi disimpan'));
  };

  const handleToggle = (key, checked) => {
    updatePrefs({ ...prefs, [key]: checked });
    notify('success', t('Preferensi disimpan'));
  };

  return (
    <SectionCard id="preferences" title={t('Preferensi')}>
      <div className="row g-3 mb-4">
        <div className="col-12">
          <FormField
            as="select"
            label={t('Mata uang')}
            name="currency"
            value={prefs.currency || 'IDR'}
            onChange={(event) => handleSelect('currency', event.target.value)}
            hint={t(
              'Konversi kurs diatur Back-End. Saat ini nilai tetap tampil dalam Rupiah.',
            )}
          >
            {currencyOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </FormField>
        </div>
        <div className="col-12">
          <FormField
            as="select"
            label={t('Zona waktu')}
            name="timezone"
            value={prefs.timezone || 'auto'}
            onChange={(event) => handleSelect('timezone', event.target.value)}
          >
            <option value="auto">
              {t('Sesuai lokasi perangkat')} ({detectedZone})
            </option>
            {timezoneOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </FormField>
        </div>
      </div>

      <ul className="list-unstyled d-grid gap-3 mb-4">
        {preferenceList.map((item) => (
          <li
            key={item.key}
            className="d-flex justify-content-between align-items-center gap-3"
          >
            <div>
              <label htmlFor={`pref-${item.key}`} className="fw-semibold">
                {t(item.title)}
              </label>
              <span className="d-block gh-text-secondary text-muted-gh">
                {t(item.text)}
              </span>
            </div>
            <div className="form-check form-switch mb-0">
              <input
                id={`pref-${item.key}`}
                name={item.key}
                type="checkbox"
                role="switch"
                className="form-check-input"
                checked={Boolean(prefs[item.key])}
                onChange={(event) => handleToggle(item.key, event.target.checked)}
              />
            </div>
          </li>
        ))}
      </ul>

      <h3 className="gh-label mb-1">{t('Keamanan akun')}</h3>
      <button
        type="button"
        className={`gh-security-link ${isTwoFactorOn ? 'is-on' : 'is-off'}`}
        onClick={() => setIsSecurityOpen(true)}
      >
        {isTwoFactorOn
          ? t('Autentikasi dua faktor aktif')
          : t('Autentikasi dua faktor nonaktif')}
      </button>

      <ModalDialog
        open={isSecurityOpen}
        onClose={() => setIsSecurityOpen(false)}
        title={t('Autentikasi dua faktor')}
        subtitle={t('Gunakan Google Authenticator atau aplikasi autentikator lain.')}
        size="sm"
        footer={
          <>
            <button
              type="button"
              className="btn btn-outline-secondary"
              onClick={() => setIsSecurityOpen(false)}
            >
              {t('Tutup')}
            </button>
            <button
              type="button"
              className={`btn ${isTwoFactorOn ? 'btn-outline-danger' : 'btn-gold'}`}
              onClick={toggleTwoFactor}
            >
              {isTwoFactorOn ? t('Nonaktifkan') : t('Aktifkan')}
            </button>
          </>
        }
      >
        <p className="mb-0">
          {t(
            'Pengaturan penyedia (kode QR dan kode cadangan) dikerjakan Back-End. Tombol ini hanya mengubah status demo.',
          )}
        </p>
      </ModalDialog>
    </SectionCard>
  );
}

export default function SettingsPage() {
  const { t } = useLanguage();
  const { can } = useAuth();
  useDocumentTitle(t('Pengaturan'));

  return (
    <>
      <PageHeader
        title={t('Pengaturan')}
        description={t('Sesuaikan akun, preferensi, dan informasi bisnis.')}
      />
      <div className="row g-3">
        <div className="col-lg-7">
          <div className="d-grid gap-3">
            <AccountSection />
            {can('business.edit') && <BusinessSection />}
          </div>
        </div>
        <div className="col-lg-5">
          <PreferenceSection />
        </div>
      </div>
    </>
  );
}
