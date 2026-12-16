import { useState } from 'react';
import { NavLink } from 'react-router-dom';
import BrandLogo from './BrandLogo.jsx';
import Icon from './Icons.jsx';
import { useAuth } from '../contexts/AuthContext.jsx';
import { useData } from '../contexts/DataContext.jsx';
import { useLanguage } from '../contexts/LanguageContext.jsx';
import { formatDateTime } from '../utils/format.js';

function SidebarLink({ item, isRail, onNavigate }) {
  const { t } = useLanguage();
  const getClassName = ({ isActive }) => `gh-nav-link ${isActive ? 'active' : ''}`;
  return (
    <NavLink
      to={item.path}
      end={item.path === '/'}
      onClick={onNavigate}
      className={getClassName}
      title={isRail ? t(item.label) : undefined}
      aria-label={isRail ? t(item.label) : undefined}
    >
      <Icon name={item.icon} />
      <span className="gh-label-text">{t(item.label)}</span>
    </NavLink>
  );
}

export default function AppSidebar({
  isOpen,
  isRail,
  onClose,
  onToggleRail,
  onOpenHelp,
}) {
  const { menu } = useAuth();
  const { profile, importHistory, dataSource } = useData();
  const { t } = useLanguage();
  const [closedGroups, setClosedGroups] = useState([]);
  const groups = [...new Set(menu.map((item) => item.group))];
  const lastImport = importHistory[0];

  const sourceStatus = {
    empty: 'Belum ada data',
    dummy: 'Mode data dummy',
    import: 'Dari file ekspor',
  };

  const toggleGroup = (group) => {
    setClosedGroups(
      closedGroups.includes(group)
        ? closedGroups.filter((item) => item !== group)
        : [...closedGroups, group],
    );
  };

  return (
    <>
      {isOpen && <div className="gh-backdrop" onClick={onClose} aria-hidden="true" />}
      <aside id="gh-sidebar" className={`gh-sidebar ${isOpen ? 'is-open' : ''}`}>
        <div className="gh-sidebar-head">
          <BrandLogo />
          <button
            type="button"
            className="btn gh-icon-button gh-sidebar-toggle d-none d-md-inline-flex"
            onClick={onToggleRail}
            aria-label={t('Ciutkan sidebar')}
            aria-controls="gh-sidebar"
            aria-expanded={!isRail}
          >
            <Icon name="sidebarClose" size={18} />
          </button>
          <button
            type="button"
            className="btn-close d-md-none"
            onClick={onClose}
            aria-label={t('Tutup menu')}
          />
        </div>
        <p className="gh-tagline">{profile.tagline}</p>

        <nav className="flex-grow-1" aria-label={t('Navigasi utama')}>
          {groups.map((group) => {
            const isGroupOpen = isRail || !closedGroups.includes(group);
            const groupId = `nav-group-${group.replace(/\s/g, '-').toLowerCase()}`;
            return (
              <div key={group} className="mb-2">
                <button
                  type="button"
                  className="gh-nav-group-toggle"
                  onClick={() => toggleGroup(group)}
                  aria-expanded={isGroupOpen}
                  aria-controls={groupId}
                >
                  <span>{t(group)}</span>
                  <Icon name="down" size={16} />
                </button>
                {isGroupOpen && (
                  <div id={groupId}>
                    {menu
                      .filter((item) => item.group === group)
                      .map((item) => (
                        <SidebarLink
                          key={item.path}
                          item={item}
                          isRail={isRail}
                          onNavigate={onClose}
                        />
                      ))}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        <div className="gh-sidebar-foot">
          <div className="gh-source-card mb-2">
            <p className="mb-1 fw-semibold d-flex align-items-center gap-2">
              <span className="gh-status-dot" aria-hidden="true" />
              {t('Sumber data: TikTok Shop')}
            </p>
            <p className="mb-0 text-muted-gh">{t(sourceStatus[dataSource])}</p>
            {lastImport && (
              <p className="mb-0 text-muted-gh">
                {t('Impor terakhir')}: {formatDateTime(lastImport.time)}
              </p>
            )}
          </div>
          <button
            type="button"
            className="gh-nav-link"
            onClick={onOpenHelp}
            title={isRail ? t('Panduan') : undefined}
            aria-label={isRail ? t('Panduan') : undefined}
          >
            <Icon name="help" />
            <span className="gh-label-text">{t('Panduan')}</span>
          </button>
        </div>
      </aside>
    </>
  );
}
