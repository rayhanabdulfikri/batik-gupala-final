import { Suspense } from 'react';
import LoadingIndicator from './LoadingIndicator.jsx';
import NoDataGuard from './NoDataGuard.jsx';
import PageHeader from './PageHeader.jsx';
import TabNav from './TabNav.jsx';
import { useLanguage } from '../contexts/LanguageContext.jsx';
import useDocumentTitle from '../hooks/useDocumentTitle.js';
import useTabParam from '../hooks/useTabParam.js';

// requireLocalData = false untuk halaman yang datanya dari API: tiap tab menampilkan
// keadaan kosongnya sendiri, jadi tidak perlu menunggu data di browser.
export default function TabbedPage({ title, tabs, tabsLabel, requireLocalData = true }) {
  const { t } = useLanguage();
  const [activeTabId, setActiveTabId] = useTabParam(tabs);
  const activeTab = tabs.find((tab) => tab.id === activeTabId);
  const TabContent = activeTab.Content;

  useDocumentTitle(t(title));

  return (
    <>
      <PageHeader title={t(title)} description={t(activeTab.description)} />
      <NoDataGuard hasData={requireLocalData ? undefined : true}>
        <TabNav
          tabs={tabs}
          activeTabId={activeTabId}
          onChange={setActiveTabId}
          label={t(tabsLabel)}
        />
        <div role="tabpanel" id="tab-panel" aria-labelledby={`tab-${activeTabId}`}>
          <Suspense fallback={<LoadingIndicator />}>
            <TabContent />
          </Suspense>
        </div>
      </NoDataGuard>
    </>
  );
}
