import { useRef, useState } from 'react';
import Avatar from '../components/Avatar.jsx';
import FormField from '../components/FormField.jsx';
import Icon from '../components/Icons.jsx';
import PageHeader from '../components/PageHeader.jsx';
import SectionCard from '../components/SectionCard.jsx';
import { useAuth } from '../contexts/AuthContext.jsx';
import { useData } from '../contexts/DataContext.jsx';
import { useLanguage } from '../contexts/LanguageContext.jsx';
import { useUI } from '../contexts/UIContext.jsx';
import useDocumentTitle from '../hooks/useDocumentTitle.js';
import { simulateLatency } from '../services/api.js';
import { resizeAvatar } from '../utils/avatar.js';
import {
  PERMISSION_CATALOG,
  ROLES,
  ROLE_DESCRIPTIONS,
} from '../utils/constants.js';

function AccountSection() {
  const { t } = useLanguage();
  const { notify } = useUI();
  const { user } = useAuth();
  const { users, saveUser } = useData();
  const fileInputRef = useRef(null);
  const [name, setName] = useState(user.name);
  const [email, setEmail] = useState(user.email);
  const canEditEmail = user.role === 'Superadmin';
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
    if (canEditEmail && !/^\S{3,}$/.test(email)) {
      setNameError(t('Masukkan email atau nama pengguna yang valid.'));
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
          label={t('Email atau nama pengguna')}
          name="email"
          type="text"
          autoComplete="username"
          value={email}
          readOnly={!canEditEmail}
          hint={canEditEmail ? undefined : t('Email diatur oleh Superadmin.')}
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

const allRolesList = [ROLES.SUPERADMIN, ROLES.EXECUTIVE];

function AccessRightsSection() {
  const { t } = useLanguage();
  const { notify } = useUI();
  const { can, rolePermissions } = useAuth();
  const { toggleRolePermission } = useData();
  const editable = can('roles.edit');
  const executivePermissions = new Set(rolePermissions?.[ROLES.EXECUTIVE] || []);
  const groups = [...new Set(PERMISSION_CATALOG.map((item) => item.group))];

  const handleToggle = (key, checked) => {
    toggleRolePermission(ROLES.EXECUTIVE, key, checked);
    notify('success', t('Hak akses diperbarui'));
  };

  return (
    <SectionCard
      id="access-rights"
      title={t('Hak akses')}
      subtitle={t(
        'Superadmin selalu memegang semua akses. Izin di bawah mengatur peran Executive.',
      )}
    >
      <p className="gh-text-secondary text-muted-gh">
        {editable
          ? t('Perubahan langsung berlaku untuk semua anggota dengan peran Executive.')
          : t('Hanya Superadmin yang dapat mengubah hak akses.')}
      </p>
      {groups.map((group) => (
        <div key={group} className="mb-3">
          <h3 className="gh-label mb-2">{t(group)}</h3>
          <ul className="list-unstyled d-grid gap-2 mb-0">
            {PERMISSION_CATALOG.filter((item) => item.group === group).map((item) => (
              <li
                key={item.key}
                className="d-flex justify-content-between align-items-center gap-3"
              >
                <span>{t(item.label)}</span>
                <div className="form-check form-switch mb-0">
                  <input
                    id={`perm-${item.key}`}
                    type="checkbox"
                    role="switch"
                    className="form-check-input"
                    checked={executivePermissions.has(item.key)}
                    disabled={!editable}
                    onChange={(event) => handleToggle(item.key, event.target.checked)}
                    aria-label={t('{role}: {permission}', {
                      role: t(ROLES.EXECUTIVE),
                      permission: t(item.label),
                    })}
                  />
                </div>
              </li>
            ))}
          </ul>
        </div>
      ))}
      <ul className="list-unstyled mb-0">
        {allRolesList
          .filter((role) => role === ROLES.SUPERADMIN)
          .map((role) => (
            <li key={role} className="gh-text-secondary text-muted-gh">
              {t(role)}: {t(ROLE_DESCRIPTIONS[role])}
            </li>
          ))}
      </ul>
    </SectionCard>
  );
}

function DataMaintenanceSection() {
  const { t } = useLanguage();
  const { notify, confirm } = useUI();
  const { clearAllData } = useData();

  const handleClear = async () => {
    const isConfirmed = await confirm({
      title: t('Kosongkan semua data?'),
      message: t(
        'Seluruh data transaksi, produk, dan impor dihapus. Akun anggota dan hak akses tetap tersimpan.',
      ),
      confirmLabel: t('Kosongkan data'),
      danger: true,
    });
    if (isConfirmed) {
      clearAllData();
      notify('success', t('Data dikosongkan'), t('Muat data atau impor ulang untuk mulai lagi.'));
    }
  };

  return (
    <SectionCard
      id="data-maintenance"
      title={t('Data & pemeliharaan')}
      subtitle={t('Tindakan berikut hanya tersedia untuk Superadmin.')}
    >
      <p className="gh-text-secondary text-muted-gh">
        {t('Kosongkan data untuk menghapus seluruh data operasional tanpa menghapus anggota tim.')}
      </p>
      <button type="button" className="btn btn-outline-danger" onClick={handleClear}>
        <Icon name="delete" size={16} /> {t('Kosongkan data')}
      </button>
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
        description={t('Sesuaikan akun, hak akses, dan informasi bisnis.')}
      />
      <div className="row g-3">
        <div className="col-lg-7">
          <div className="d-grid gap-3">
            <AccountSection />
            {can('business.edit') && <BusinessSection />}
            {can('data.clear') && <DataMaintenanceSection />}
          </div>
        </div>
        <div className="col-lg-5">
          {can('page.settings') && <AccessRightsSection />}
        </div>
      </div>
    </>
  );
}
