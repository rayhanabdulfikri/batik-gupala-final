import { useSearchParams } from 'react-router-dom';

export default function useTabParam(tabs) {
  const [params, setParams] = useSearchParams();
  const requestedTab = params.get('tab');
  const activeTabId = tabs.some((tab) => tab.id === requestedTab)
    ? requestedTab
    : tabs[0].id;

  const setActiveTabId = (tabId) => {
    setParams({ tab: tabId }, { replace: true });
  };

  return [activeTabId, setActiveTabId];
}
