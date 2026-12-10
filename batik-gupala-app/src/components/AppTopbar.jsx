import { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Avatar from './Avatar.jsx';
import DateRangePicker from './DateRangePicker.jsx';
import Icon from './Icons.jsx';
import { useAuth } from '../contexts/AuthContext.jsx';
import { useData } from '../contexts/DataContext.jsx';
import { useLanguage } from '../contexts/LanguageContext.jsx';
import { useUI } from '../contexts/UIContext.jsx';
import useClickOutside from '../hooks/useClickOutside.js';
import { formatDateTime } from '../utils/format.js';

export default function AppTopbar({ isRail, onOpenMenu, onToggleRail }) {
  const { user, logout, can } = useAuth();
  const { notifications, markNotificationsRead } = useData();
  const { t } = useLanguage();
  const { notify } = useUI();
  const navigate = useNavigate();
  const [searchText, setSearchText] = useState('');
  const [openPanel, setOpenPanel] = useState(null);
  const panelsRef = useRef(null);
  useClickOutside(panelsRef, () => setOpenPanel(null), openPanel !== null);

  const unreadCount = notifications.filter((item) => !item.read).length;

  const submitSearch = (event) => {
    event.preventDefault();
    const keyword = searchText.trim();
    navigate(
      keyword ? `/transactions?q=${encodeURIComponent(keyword)}` : '/transactions',
    );
  };

  const togglePanel = (name) => {
    setOpenPanel(openPanel === name ? null : name);
  };

  const handleLogout = () => {
    logout();
    notify('info', t('Anda telah keluar'), t('Sampai jumpa kembali.'));
    navigate('/login');
  };

  return (
    <header className="gh-topbar">
      <button
        type="button"
        className="btn gh-icon-button d-md-none"
        onClick={onOpenMenu}
        aria-label={t('Buka menu navigasi')}
        aria-controls="gh-sidebar"
      >
        <Icon name="menu" />
      </button>
      {isRail && (
        <button
          type="button"
          className="btn gh-icon-button d-none d-md-inline-flex"
          onClick={onToggleRail}
          aria-label={t('Perluas sidebar')}
          aria-controls="gh-sidebar"
          aria-expanded="false"
        >
          <Icon name="sidebarOpen" />
        </button>
      )}

      <form className="gh-search" role="search" onSubmit={submitSearch}>
        <input
          id="global-search"
          name="q"
          type="search"
          autoComplete="off"
          value={searchText}
          onChange={(event) => setSearchText(event.target.value)}
          placeholder={t('Cari pesanan, produk, atau SKU')}
          aria-label={t('Cari pesanan, produk, atau SKU')}
        />
        <button type="submit" className="gh-search-submit" aria-label={t('Cari')}>
          <Icon name="search" size={18} />
        </button>
      </form>

      <div className="gh-topbar-actions" ref={panelsRef}>
        <DateRangePicker />

        <div className="position-relative">
          <button
            type="button"
            className="btn gh-topbar-btn position-relative"
            onClick={() => {
              togglePanel('notifications');
              markNotificationsRead();
            }}
            aria-expanded={openPanel === 'notifications'}
            aria-label={t('Notifikasi: {count} baru', { count: unreadCount })}
          >
            <Icon name="bell" />
            {unreadCount > 0 && <span className="gh-notif-dot" aria-hidden="true" />}
          </button>
          {openPanel === 'notifications' && (
            <div
              className="gh-popover gh-popover-end"
              role="region"
              aria-label={t('Aktivitas bisnis')}
            >
              <p className="gh-label">{t('Aktivitas bisnis')}</p>
              {notifications.length === 0 && (
                <p className="text-muted-gh mb-0">{t('Belum ada aktivitas.')}</p>
              )}
              <ul className="list-unstyled d-grid gap-3 mb-0 gh-popover-scroll">
                {notifications.slice(0, 8).map((item) => (
                  <li key={item.id}>
                    <strong className="d-block">{t(item.title)}</strong>
                    <span className="gh-text-secondary text-muted-gh">
                      {item.detail} · {formatDateTime(item.time)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <div className="position-relative">
          <button
            type="button"
            className="btn gh-profile-button"
            onClick={() => togglePanel('profile')}
            aria-expanded={openPanel === 'profile'}
            aria-label={t('Menu akun {name}', { name: user.name })}
          >
            <Avatar user={user} size={32} />
            <span className="d-none d-lg-flex flex-column text-start">
              <strong className="gh-profile-name">{user.name}</strong>
              <span className="gh-text-secondary text-muted-gh">{t(user.role)}</span>
            </span>
            <Icon name="down" size={16} className="d-none d-lg-block" />
          </button>
          {openPanel === 'profile' && (
            <div className="gh-popover gh-popover-end gh-popover-narrow">
              <div className="px-2 pb-2">
                <strong className="d-block">{user.name}</strong>
                <span className="gh-text-secondary text-muted-gh">{user.email}</span>
              </div>
              <hr className="my-1" />
              <Link
                to="/settings"
                className="gh-menu-link"
                onClick={() => setOpenPanel(null)}
              >
                <Icon name="settings" size={18} /> {t('Pengaturan akun')}
              </Link>
              {can('users.manage') && (
                <Link
                  to="/users"
                  className="gh-menu-link"
                  onClick={() => setOpenPanel(null)}
                >
                  <Icon name="users" size={18} /> {t('Kelola tim')}
                </Link>
              )}
              <hr className="my-1" />
              <button
                type="button"
                className="gh-menu-link text-danger-gh"
                onClick={handleLogout}
              >
                <Icon name="logout" size={18} /> {t('Keluar')}
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
