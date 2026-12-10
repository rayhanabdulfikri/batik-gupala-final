import { Link } from 'react-router-dom';
import PageHeader from './PageHeader.jsx';
import { useLanguage } from '../contexts/LanguageContext.jsx';

const tabs = [
  { path: '/data/import', label: 'Impor Data' },
  { path: '/data/history', label: 'Riwayat Impor' },
  { path: '/data/quality', label: 'Kualitas Data' },
];

export default function DataManagementHeading({ current, title, description, actions }) {
  const { t } = useLanguage();
  return (
    <>
      <nav aria-label={t('Data Management')} className="gh-scroll-x mb-3">
        <ul className="nav flex-wrap gap-2">
          {tabs.map((tab) => (
            <li key={tab.path} className="nav-item">
              <Link
                to={tab.path}
                className={`gh-tab-link ${current === tab.path ? 'active' : ''}`}
                aria-current={current === tab.path ? 'page' : undefined}
              >
                {t(tab.label)}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <PageHeader title={title} description={description} actions={actions} />
    </>
  );
}
