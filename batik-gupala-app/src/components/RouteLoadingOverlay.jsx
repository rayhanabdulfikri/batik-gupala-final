import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useLanguage } from '../contexts/LanguageContext.jsx';
import { subscribeLoading } from '../utils/loadingBus.js';

// Durasi minimum overlay terlihat agar animasi tidak sekadar berkedip.
const MIN_VISIBLE_MS = 400;

// Pop-up "Memuat..." saat berpindah menu/tab atau ketika halaman mengambil data.
export default function RouteLoadingOverlay() {
  const { t } = useLanguage();
  const { pathname } = useLocation();
  const [visible, setVisible] = useState(false);
  const pendingRef = useRef(0);
  const hideTimer = useRef(null);
  const holdUntil = useRef(0);
  const previousPath = useRef(pathname);

  const scheduleHide = useCallback(() => {
    const wait = Math.max(0, holdUntil.current - Date.now());
    clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => {
      if (pendingRef.current === 0) {
        setVisible(false);
      }
    }, wait);
  }, []);

  useEffect(() => {
    const unsubscribe = subscribeLoading((count) => {
      pendingRef.current = count;
      if (count > 0) {
        clearTimeout(hideTimer.current);
        holdUntil.current = Math.max(holdUntil.current, Date.now() + MIN_VISIBLE_MS);
        setVisible(true);
      } else {
        scheduleHide();
      }
    });
    return () => {
      unsubscribe();
      clearTimeout(hideTimer.current);
    };
  }, [scheduleHide]);

  useLayoutEffect(() => {
    if (previousPath.current === pathname) {
      return;
    }
    previousPath.current = pathname;
    clearTimeout(hideTimer.current);
    holdUntil.current = Date.now() + MIN_VISIBLE_MS;
    setVisible(true);
    scheduleHide();
  }, [pathname, scheduleHide]);

  if (!visible) {
    return null;
  }

  return (
    <div
      className="gh-route-loading"
      role="status"
      aria-live="polite"
      aria-label={t('Memuat...')}
    >
      <div className="gh-route-loading-card">
        <span className="spinner-border" aria-hidden="true" />
        <span>{t('Memuat...')}</span>
      </div>
    </div>
  );
}
