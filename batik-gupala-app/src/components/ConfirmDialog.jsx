import ModalDialog from './ModalDialog.jsx';
import { useLanguage } from '../contexts/LanguageContext.jsx';

export default function ConfirmDialog({ state, onClose }) {
  const { t } = useLanguage();
  const confirmClass = state?.danger ? 'btn-danger' : 'btn-gold';
  return (
    <ModalDialog
      open={Boolean(state)}
      size="sm"
      title={state?.title || t('Konfirmasi')}
      onClose={() => onClose(false)}
      footer={
        <>
          <button
            type="button"
            className="btn btn-outline-secondary"
            onClick={() => onClose(false)}
          >
            {t('Batal')}
          </button>
          <button
            type="button"
            className={`btn ${confirmClass}`}
            onClick={() => onClose(true)}
          >
            {state?.confirmLabel || t('Ya, lanjutkan')}
          </button>
        </>
      }
    >
      <p className="mb-0">{state?.message}</p>
    </ModalDialog>
  );
}
