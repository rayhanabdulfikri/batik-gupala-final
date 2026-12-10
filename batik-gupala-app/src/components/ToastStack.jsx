import Icon from './Icons.jsx';
import { useLanguage } from '../contexts/LanguageContext.jsx';

const toastIcons = {
  success: 'success',
  danger: 'alert',
  warning: 'alert',
  info: 'info',
  loading: 'loading',
};

export default function ToastStack({ toasts, onClose }) {
  const { t } = useLanguage();
  return (
    <div
      className="gh-toasts"
      role="region"
      aria-label={t('Notifikasi aplikasi')}
      aria-live="polite"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={`gh-toast gh-toast-${toast.type}`}
          role={toast.type === 'danger' ? 'alert' : 'status'}
        >
          <span className={toast.type === 'loading' ? 'gh-spin' : ''}>
            <Icon name={toastIcons[toast.type]} />
          </span>
          <div className="flex-grow-1">
            <strong className="d-block">{toast.title}</strong>
            {toast.message && <p className="mb-0 text-muted-gh small">{toast.message}</p>}
          </div>
          <button
            type="button"
            className="btn-close"
            onClick={() => onClose(toast.id)}
            aria-label={t('Tutup notifikasi')}
          />
        </div>
      ))}
    </div>
  );
}
