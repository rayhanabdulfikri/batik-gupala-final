import { useState } from 'react';
import Avatar from '../components/Avatar.jsx';
import DataTable from '../components/DataTable.jsx';
import FilterSelect from '../components/FilterSelect.jsx';
import FormField from '../components/FormField.jsx';
import Icon from '../components/Icons.jsx';
import ModalDialog from '../components/ModalDialog.jsx';
import PageHeader from '../components/PageHeader.jsx';
import SectionCard from '../components/SectionCard.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import TableToolbar from '../components/TableToolbar.jsx';
import { useAuth } from '../contexts/AuthContext.jsx';
import { useData } from '../contexts/DataContext.jsx';
import { useLanguage } from '../contexts/LanguageContext.jsx';
import { useUI } from '../contexts/UIContext.jsx';
import useDocumentTitle from '../hooks/useDocumentTitle.js';
import {
  PERMISSION_CATALOG,
  ROLES,
  ROLE_DESCRIPTIONS,
  SERVER_SUPERADMIN_PERMISSIONS,
} from '../utils/constants.js';

// Izin yang di server khusus superadmin: sakelarnya dikunci dalam keadaan mati.
const isServerOnly = (key) => SERVER_SUPERADMIN_PERMISSIONS.includes(key);

const emptyMember = { name: '', email: '', role: ROLES.EXECUTIVE, password: '' };

const statusOptions = [
  { value: 'all', label: 'Semua status' },
  { value: 'Aktif', label: 'Aktif' },
  { value: 'Diundang', label: 'Diundang' },
  { value: 'Nonaktif', label: 'Nonaktif' },
];

export default function UsersPage() {
  const { t } = useLanguage();
  const { user: currentUser, can, isSuperadmin } = useAuth();
  const canManageUsers = can('users.manage');
  const canEditRoles = can('roles.edit');
  const { notify, confirm } = useUI();
  const { users, prefs, saveUser, deleteUser, rolePermissions, toggleRolePermission } =
    useData();
  const [query, setQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [form, setForm] = useState(null);
  const [accessUser, setAccessUser] = useState(null);
  const [accessPermissions, setAccessPermissions] = useState([]);
  const [errors, setErrors] = useState({});
  useDocumentTitle(t('Manajemen Pengguna'));

  const activeCount = users.filter((item) => item.status === 'Aktif').length;
  const invitedCount = users.filter((item) => item.status === 'Diundang').length;
  const roleCounts = Object.values(ROLES).map((role) => ({
    role,
    count: users.filter((item) => item.role === role).length,
  }));
  const executivePermissions = new Set(rolePermissions?.[ROLES.EXECUTIVE] || []);

  const rows = users
    .filter((item) =>
      `${item.name} ${item.email}`.toLowerCase().includes(query.toLowerCase()),
    )
    .filter((item) => roleFilter === 'all' || item.role === roleFilter)
    .filter((item) => statusFilter === 'all' || item.status === statusFilter);

  const openForm = (member) => {
    setErrors({});
    setForm(member ? { ...member, password: '' } : { ...emptyMember });
  };

  const validateForm = () => {
    const nextErrors = {};
    const emailTaken = users.some(
      (item) =>
        item.email.toLowerCase() === form.email.toLowerCase() && item.id !== form.id,
    );
    if (!form.name.trim()) {
      nextErrors.name = t('Nama wajib diisi.');
    }
    if (!/^\S{3,}$/.test(form.email)) {
      nextErrors.email = t('Email atau nama pengguna tidak valid.');
    } else if (emailTaken) {
      nextErrors.email = t('Email atau nama pengguna sudah terdaftar.');
    }
    if (!form.id && form.password.length < 8) {
      nextErrors.password = t('Kata sandi awal minimal 8 karakter.');
    }
    return nextErrors;
  };

  const submitForm = () => {
    const nextErrors = validateForm();
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      return;
    }
    const payload = { ...form };
    if (form.id && !form.password) {
      delete payload.password;
    }
    if (!form.id) {
      payload.status = 'Diundang';
      payload.avatar = null;
      payload.lastLogin = null;
    }
    saveUser(payload);
    notify(
      'success',
      form.id ? t('Anggota diperbarui') : t('Undangan terkirim'),
      form.id ? '' : form.email,
    );
    setForm(null);
  };

  const toggleStatus = (member) => {
    const nextStatus = member.status === 'Nonaktif' ? 'Aktif' : 'Nonaktif';
    saveUser({ id: member.id, status: nextStatus });
    notify(
      'success',
      nextStatus === 'Aktif' ? t('Akun diaktifkan') : t('Akun dinonaktifkan'),
    );
  };

  const handleDelete = async (member) => {
    const isConfirmed = await confirm({
      title: t('Hapus anggota?'),
      message: t('{name} tidak akan bisa masuk lagi.', { name: member.name }),
      confirmLabel: t('Hapus'),
      danger: true,
    });
    if (isConfirmed) {
      deleteUser(member.id);
      notify('success', t('Anggota dihapus'));
    }
  };

  const handleTogglePermission = (permission, allowed) => {
    toggleRolePermission(ROLES.EXECUTIVE, permission, allowed);
    notify('success', t('Hak akses diperbarui'));
  };

  const openAccess = (member) => {
    if (!isSuperadmin) {
      return;
    }
    const base = Array.isArray(member.permissions)
      ? member.permissions
      : rolePermissions?.[member.role] || [];
    setAccessUser(member);
    setAccessPermissions([...base]);
  };

  const toggleAccessPermission = (key, allowed) => {
    setAccessPermissions((current) =>
      allowed ? [...new Set([...current, key])] : current.filter((item) => item !== key),
    );
  };

  const saveAccess = () => {
    saveUser({ id: accessUser.id, permissions: accessPermissions });
    notify('success', t('Hak akses diperbarui'), accessUser.name);
    setAccessUser(null);
  };

  const resetAccess = () => {
    saveUser({ id: accessUser.id, permissions: null });
    notify('success', t('Akses mengikuti peran'), accessUser.name);
    setAccessUser(null);
  };

  const columns = [
    {
      key: 'name',
      header: t('Nama'),
      render: (member) => (
        <div className="d-flex align-items-center gap-2">
          <Avatar user={member} size={36} />
          <strong>{member.name}</strong>
        </div>
      ),
    },
    { key: 'email', header: 'Email', hideOnMobile: true },
    {
      key: 'role',
      header: t('Peran'),
      render: (member) => (
        <div className="d-flex flex-column align-items-start gap-1">
          <StatusBadge>{member.role}</StatusBadge>
          {Array.isArray(member.permissions) && (
            <small className="text-muted-gh">{t('Akses khusus')}</small>
          )}
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (member) => <StatusBadge>{member.status}</StatusBadge>,
    },
    {
      key: 'actions',
      header: t('Aksi'),
      align: 'end',
      render: (member) =>
        canManageUsers ? (
          <div className="d-flex justify-content-end gap-1">
            {isSuperadmin && member.role !== ROLES.SUPERADMIN && (
              <button
                type="button"
                className="btn btn-sm btn-outline-secondary"
                onClick={() => openAccess(member)}
                aria-label={t('Atur akses {name}', { name: member.name })}
                title={t('Atur akses')}
              >
                <Icon name="shield" size={16} />
              </button>
            )}
            <button
              type="button"
              className="btn btn-sm btn-outline-secondary"
              onClick={() => openForm(member)}
              aria-label={t('Ubah {name}', { name: member.name })}
            >
              <Icon name="edit" size={16} />
            </button>
            {!member.isProtected && member.id !== currentUser.id && (
              <>
                <button
                  type="button"
                  className="btn btn-sm btn-outline-secondary"
                  onClick={() => toggleStatus(member)}
                  aria-label={
                    member.status === 'Nonaktif'
                      ? t('Aktifkan {name}', { name: member.name })
                      : t('Nonaktifkan {name}', { name: member.name })
                  }
                >
                  <Icon
                    name={member.status === 'Nonaktif' ? 'check' : 'eyeOff'}
                    size={16}
                  />
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-outline-danger"
                  onClick={() => handleDelete(member)}
                  aria-label={t('Hapus {name}', { name: member.name })}
                >
                  <Icon name="delete" size={16} />
                </button>
              </>
            )}
          </div>
        ) : (
          <span className="text-muted-gh">–</span>
        ),
    },
  ];

  const roleOptions = Object.values(ROLES);

  return (
    <>
      <PageHeader
        title={t('Manajemen Pengguna')}
        description={t('Atur anggota tim dan hak akses per peran.')}
        actions={
          canManageUsers ? (
            <button
              type="button"
              className="btn btn-gold gh-icon-text"
              onClick={() => openForm(null)}
            >
              <Icon name="userPlus" size={18} /> {t('Undang anggota')}
            </button>
          ) : undefined
        }
      />

      <div className="row g-3 mb-4">
        <div className="col-12 col-sm-6 col-lg-4">
          <article className="gh-card gh-info-card h-100">
            <span className="gh-brand-chip">
              <Icon name="users" size={24} />
            </span>
            <div>
              <h2 className="gh-section-title mb-1">{t('Anggota tim')}</h2>
              <p className="gh-stat-value mb-1">{users.length}</p>
              <p className="gh-text-secondary text-muted-gh mb-0">
                {t('{active} aktif · {invited} undangan menunggu', {
                  active: activeCount,
                  invited: invitedCount,
                })}
              </p>
            </div>
          </article>
        </div>
        <div className="col-12 col-sm-6 col-lg-4">
          <article className="gh-card gh-info-card h-100">
            <span className="gh-brand-chip">
              <Icon name="userPlus" size={24} />
            </span>
            <div>
              <h2 className="gh-section-title mb-1">{t('Peran akses')}</h2>
              <ul className="list-unstyled mb-0 gh-text-secondary">
                {roleCounts.map((item) => (
                  <li key={item.role}>
                    {t(item.role)}: <strong>{item.count}</strong>
                  </li>
                ))}
              </ul>
            </div>
          </article>
        </div>
        <div className="col-12 col-sm-6 col-lg-4">
          <article className="gh-card gh-info-card h-100">
            <span className="gh-brand-chip">
              <Icon name="shield" size={24} />
            </span>
            <div>
              <h2 className="gh-section-title mb-1">{t('Akses aman')}</h2>
              <p className="gh-text-secondary mb-1">{t('Akun pemilik terlindungi')}</p>
              <StatusBadge tone={prefs.twoFactor ? 'success' : 'neutral'}>
                {prefs.twoFactor ? t('2FA aktif') : t('2FA nonaktif')}
              </StatusBadge>
            </div>
          </article>
        </div>
      </div>

      <SectionCard
        id="members"
        flush
        className="mb-4"
        title={t('Daftar anggota')}
        subtitle={t('{count} anggota ditampilkan', { count: rows.length })}
      >
        <TableToolbar
          searchId="member-search"
          searchName="memberSearch"
          searchLabel={t('Cari anggota')}
          searchPlaceholder={t('Cari nama atau email')}
          searchValue={query}
          onSearchChange={(event) => setQuery(event.target.value)}
        >
          <div className="gh-filter-select">
            <label htmlFor="member-role" className="visually-hidden">
              {t('Filter peran')}
            </label>
            <select
              id="member-role"
              name="memberRole"
              className="form-select gh-input"
              value={roleFilter}
              onChange={(event) => setRoleFilter(event.target.value)}
            >
              <option value="all">{t('Semua peran')}</option>
              {roleOptions.map((role) => (
                <option key={role} value={role}>
                  {t(role)}
                </option>
              ))}
            </select>
          </div>
          <FilterSelect
            legend={t('Filter status anggota')}
            name="member-status"
            value={statusFilter}
            options={statusOptions}
            onChange={setStatusFilter}
          />
        </TableToolbar>
        <DataTable
          caption={t('Daftar anggota tim')}
          columns={columns}
          rows={rows}
          pageSize={8}
        />
      </SectionCard>

      <SectionCard
        id="permissions"
        title={t('Hak akses per peran')}
        subtitle={
          canEditRoles
            ? t('Ubah langsung izin peran Executive lewat sakelar di bawah.')
            : t('Daftar menu yang dapat dibuka tiap peran.')
        }
      >
        <ul className="list-unstyled row g-2 mb-3">
          {roleOptions.map((role) => (
            <li key={role} className="col-md-6">
              <strong>{t(role)}</strong>
              <span className="d-block gh-text-secondary text-muted-gh">
                {t(ROLE_DESCRIPTIONS[role])}
              </span>
            </li>
          ))}
        </ul>
        <div
          className="table-responsive gh-scroll"
          tabIndex={0}
          role="region"
          aria-label={t('Matriks hak akses')}
        >
          <table className="table gh-table mb-0">
            <caption className="visually-hidden">{t('Matriks hak akses')}</caption>
            <thead>
              <tr>
                <th scope="col">{t('Izin')}</th>
                {roleOptions.map((role) => (
                  <th key={role} scope="col" className="text-center">
                    {t(role)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {PERMISSION_CATALOG.map((item) => (
                <tr key={item.key}>
                  <th scope="row">{t(item.label)}</th>
                  {roleOptions.map((role) => (
                    <td key={role} className="text-center">
                      {role === ROLES.SUPERADMIN ? (
                        <Icon
                          name="check"
                          label={t('Diizinkan')}
                          className="text-success-gh"
                        />
                      ) : canEditRoles ? (
                        <div className="form-check form-switch d-inline-block mb-0">
                          <input
                            id={`matrix-${item.key}`}
                            type="checkbox"
                            role="switch"
                            className="form-check-input"
                            checked={
                              !isServerOnly(item.key) &&
                              executivePermissions.has(item.key)
                            }
                            disabled={isServerOnly(item.key)}
                            title={
                              isServerOnly(item.key)
                                ? t('Hanya untuk Superadmin')
                                : undefined
                            }
                            onChange={(event) =>
                              handleTogglePermission(item.key, event.target.checked)
                            }
                            aria-label={t('{role}: {permission}', {
                              role: t(ROLES.EXECUTIVE),
                              permission: t(item.label),
                            })}
                          />
                        </div>
                      ) : executivePermissions.has(item.key) ? (
                        <Icon
                          name="check"
                          label={t('Diizinkan')}
                          className="text-success-gh"
                        />
                      ) : (
                        <span aria-label={t('Tidak diizinkan')}>–</span>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>

      <ModalDialog
        open={Boolean(form)}
        onClose={() => setForm(null)}
        title={form?.id ? t('Ubah anggota') : t('Undang anggota')}
        footer={
          <>
            <button
              type="button"
              className="btn btn-outline-secondary"
              onClick={() => setForm(null)}
            >
              {t('Batal')}
            </button>
            <button type="button" className="btn btn-gold" onClick={submitForm}>
              {form?.id ? t('Simpan') : t('Kirim undangan')}
            </button>
          </>
        }
      >
        {form && (
          <>
            <FormField
              label={t('Nama lengkap')}
              name="memberName"
              autoComplete="off"
              value={form.name}
              error={errors.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
            />
            <FormField
              type="text"
              label={t('Email atau nama pengguna')}
              name="memberEmail"
              autoComplete="off"
              value={form.email}
              error={errors.email}
              onChange={(event) => setForm({ ...form, email: event.target.value })}
            />
            <FormField
              as="select"
              label={t('Peran')}
              name="memberRoleSelect"
              value={form.role}
              disabled={Boolean(form.isProtected) || !canEditRoles}
              onChange={(event) => setForm({ ...form, role: event.target.value })}
            >
              {roleOptions.map((role) => (
                <option key={role} value={role}>
                  {t(role)}
                </option>
              ))}
            </FormField>
            <FormField
              type="password"
              label={form.id ? t('Kata sandi baru (opsional)') : t('Kata sandi awal')}
              name="memberPassword"
              autoComplete="new-password"
              value={form.password}
              error={errors.password}
              onChange={(event) => setForm({ ...form, password: event.target.value })}
            />
          </>
        )}
      </ModalDialog>

      <ModalDialog
        open={Boolean(accessUser)}
        onClose={() => setAccessUser(null)}
        size="lg"
        title={t('Atur akses · {name}', { name: accessUser?.name || '' })}
        subtitle={t(
          'Izin khusus ini hanya berlaku untuk anggota ini dan menimpa pengaturan peran.',
        )}
        footer={
          <>
            <button
              type="button"
              className="btn btn-outline-secondary"
              onClick={() => setAccessUser(null)}
            >
              {t('Batal')}
            </button>
            <button
              type="button"
              className="btn btn-outline-secondary"
              onClick={resetAccess}
            >
              {t('Ikuti peran')}
            </button>
            <button type="button" className="btn btn-gold" onClick={saveAccess}>
              {t('Simpan')}
            </button>
          </>
        }
      >
        {accessUser && (
          <div className="d-grid gap-2">
            {PERMISSION_CATALOG.map((item) => (
              <div
                key={item.key}
                className="d-flex justify-content-between align-items-center gap-3"
              >
                <div>
                  <span>{t(item.label)}</span>
                  <small className="d-block text-muted-gh">{t(item.group)}</small>
                </div>
                <div className="form-check form-switch mb-0">
                  <input
                    id={`member-access-${item.key}`}
                    type="checkbox"
                    role="switch"
                    className="form-check-input"
                    checked={
                      !isServerOnly(item.key) && accessPermissions.includes(item.key)
                    }
                    disabled={isServerOnly(item.key)}
                    title={
                      isServerOnly(item.key) ? t('Hanya untuk Superadmin') : undefined
                    }
                    onChange={(event) =>
                      toggleAccessPermission(item.key, event.target.checked)
                    }
                    aria-label={t('{role}: {permission}', {
                      role: accessUser.name,
                      permission: t(item.label),
                    })}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </ModalDialog>
    </>
  );
}
