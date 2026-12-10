import { useEffect, useId, useRef } from 'react';
import { useLanguage } from '../contexts/LanguageContext.jsx';

export default function ModalDialog({
  open,
  title,
  subtitle,
  onClose,
  children,
  footer,
  size = 'md',
}) {
  const { t } = useLanguage();
  const titleId = useId();
  const dialogRef = useRef(null);
  const closeRef = useRef(onClose);

  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) {
      return undefined;
    }
    const previousFocus = document.activeElement;
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') {
        closeRef.current();
      }
    };
    document.addEventListener('keydown', closeOnEscape);
    document.body.classList.add('overflow-hidden');
    dialogRef.current?.focus();
    return () => {
      document.removeEventListener('keydown', closeOnEscape);
      document.body.classList.remove('overflow-hidden');
      previousFocus?.focus?.();
    };
  }, [open]);

  if (!open) {
    return null;
  }

  const closeOnBackdrop = (event) => {
    if (event.target === event.currentTarget) {
      onClose();
    }
  };

  return (
    <div className="gh-modal-backdrop" onMouseDown={closeOnBackdrop}>
      <div
        ref={dialogRef}
        className={`gh-modal gh-modal-${size}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
      >
        <header className="d-flex justify-content-between gap-3 p-4 pb-2">
          <div>
            <h2 id={titleId} className="gh-modal-title">
              {title}
            </h2>
            {subtitle && (
              <p className="gh-text-secondary text-muted-gh mb-0">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            className="btn-close"
            onClick={onClose}
            aria-label={t('Tutup dialog')}
          />
        </header>
        <div className="gh-modal-body px-4 py-3">{children}</div>
        {footer && (
          <footer className="d-flex justify-content-end gap-2 p-3 border-top">
            {footer}
          </footer>
        )}
      </div>
    </div>
  );
}
