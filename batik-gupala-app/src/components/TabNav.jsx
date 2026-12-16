import { useLanguage } from '../contexts/LanguageContext.jsx';

export default function TabNav({ tabs, activeTabId, onChange, label }) {
  const { t } = useLanguage();

  return (
    <nav aria-label={label} className="gh-tab-nav gh-scroll-x mb-4">
      <ul className="nav flex-wrap gap-2" role="tablist">
        {tabs.map((tab) => {
          const isActive = tab.id === activeTabId;
          return (
            <li key={tab.id} className="nav-item" role="presentation">
              <button
                type="button"
                role="tab"
                id={`tab-${tab.id}`}
                aria-selected={isActive}
                aria-controls="tab-panel"
                className={`gh-tab-link ${isActive ? 'active' : ''}`}
                onClick={() => onChange(tab.id)}
              >
                {t(tab.label)}
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
