import { Suspense, useState } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import AppSidebar from './AppSidebar.jsx';
import AppTopbar from './AppTopbar.jsx';
import GupalaAiChat from './GupalaAiChat.jsx';
import HelpGuideModal from './HelpGuideModal.jsx';
import LoadingIndicator from './LoadingIndicator.jsx';
import RouteLoadingOverlay from './RouteLoadingOverlay.jsx';
import SidebarResizer from './SidebarResizer.jsx';
import { useAuth } from '../contexts/AuthContext.jsx';
import { useLanguage } from '../contexts/LanguageContext.jsx';
import { SIDEBAR_KEY, SIDEBAR_WIDTH, SIDEBAR_WIDTH_KEY } from '../utils/constants.js';

const readInitialRail = () => {
  try {
    const stored = localStorage.getItem(SIDEBAR_KEY);
    if (stored) {
      return stored === 'rail';
    }
  } catch {
    return false;
  }
  return window.innerWidth < 992;
};

const readInitialWidth = () => {
  try {
    const stored = Number(localStorage.getItem(SIDEBAR_WIDTH_KEY));
    if (stored >= SIDEBAR_WIDTH.min && stored <= SIDEBAR_WIDTH.max) {
      return stored;
    }
  } catch {
    return SIDEBAR_WIDTH.initial;
  }
  return SIDEBAR_WIDTH.initial;
};

const saveSetting = (key, value) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    return;
  }
};

export default function AppLayout() {
  const { user, isLoading, canAccess } = useAuth();
  const { t, lang } = useLanguage();
  const location = useLocation();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const [isRail, setIsRail] = useState(readInitialRail);
  const [sidebarWidth, setSidebarWidth] = useState(readInitialWidth);
  const [isResizing, setIsResizing] = useState(false);

  if (isLoading) {
    return <LoadingIndicator />;
  }
  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }
  if (!canAccess(location.pathname)) {
    return <Navigate to={location.pathname === '/' ? '/login' : '/'} replace />;
  }

  const toggleRail = () => {
    const next = !isRail;
    setIsRail(next);
    saveSetting(SIDEBAR_KEY, next ? 'rail' : 'full');
  };

  const collapseToRail = () => {
    setIsRail(true);
    saveSetting(SIDEBAR_KEY, 'rail');
  };

  const resizeSidebar = (nextWidth) => {
    setSidebarWidth(nextWidth);
    saveSetting(SIDEBAR_WIDTH_KEY, String(Math.round(nextWidth)));
  };

  const openHelp = () => {
    setIsMenuOpen(false);
    setIsHelpOpen(true);
  };

  return (
    <div
      className={`gh-shell ${isRail ? 'is-rail' : ''} ${isResizing ? 'is-resizing' : ''}`}
      style={{ '--gh-sidebar-width': `${sidebarWidth}px` }}
      lang={lang}
    >
      <a href="#main-content" className="gh-skip-link">
        {t('Lewati ke konten utama')}
      </a>
      <AppSidebar
        isOpen={isMenuOpen}
        isRail={isRail}
        onToggleRail={toggleRail}
        onClose={() => setIsMenuOpen(false)}
        onOpenHelp={openHelp}
      />
      {!isRail && (
        <SidebarResizer
          width={sidebarWidth}
          min={SIDEBAR_WIDTH.min}
          max={SIDEBAR_WIDTH.max}
          defaultWidth={SIDEBAR_WIDTH.initial}
          onResize={resizeSidebar}
          onCollapse={collapseToRail}
          onDragChange={setIsResizing}
        />
      )}
      <div className="gh-main">
        <AppTopbar
          isRail={isRail}
          onOpenMenu={() => setIsMenuOpen(true)}
          onToggleRail={toggleRail}
        />
        <main id="main-content" className="gh-content" tabIndex={-1}>
          <Suspense fallback={<LoadingIndicator />}>
            <Outlet />
          </Suspense>
        </main>
        <footer className="gh-footer">
          © 2026 Batik Gupala · Gupala Business Hub ·{' '}
          {t('Penjaga Warisan Budaya Nusantara')}
        </footer>
      </div>
      <HelpGuideModal open={isHelpOpen} onClose={() => setIsHelpOpen(false)} />
      <GupalaAiChat />
      <RouteLoadingOverlay />
    </div>
  );
}
