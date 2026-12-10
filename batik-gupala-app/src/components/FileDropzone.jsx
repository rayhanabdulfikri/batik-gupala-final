import { useRef, useState } from 'react';
import Icon from './Icons.jsx';
import { useLanguage } from '../contexts/LanguageContext.jsx';

export default function FileDropzone({ onFiles, disabled }) {
  const { t } = useLanguage();
  const inputRef = useRef(null);
  const [isDragging, setIsDragging] = useState(false);

  const pickFiles = (fileList) => {
    if (fileList && fileList.length > 0) {
      onFiles([...fileList]);
    }
  };

  const handleDragOver = (event) => {
    event.preventDefault();
    if (!disabled) {
      setIsDragging(true);
    }
  };

  const handleDrop = (event) => {
    event.preventDefault();
    setIsDragging(false);
    if (!disabled) {
      pickFiles(event.dataTransfer.files);
    }
  };

  const handleInputChange = (event) => {
    pickFiles(event.target.files);
    event.target.value = '';
  };

  return (
    <div
      className={`gh-dropzone ${isDragging ? 'is-dragging' : ''}`}
      onDragOver={handleDragOver}
      onDragLeave={() => setIsDragging(false)}
      onDrop={handleDrop}
    >
      <span className="gh-empty-icon">
        <Icon name="cloud" size={28} />
      </span>
      <p className="fw-semibold mb-1">
        {t('Tarik file ke sini atau pilih dari komputer')}
      </p>
      <p className="gh-text-secondary text-muted-gh gh-readable mb-3">
        {t(
          'Ekspor TikTok Shop: Semua pesanan, Pendapatan, atau Status pembayaran · .xlsx / .csv · maks. 25 MB',
        )}
      </p>
      <button
        type="button"
        className="btn btn-gold"
        disabled={disabled}
        onClick={() => inputRef.current?.click()}
      >
        <Icon name="upload" size={18} /> {t('Pilih file')}
      </button>
      <input
        ref={inputRef}
        id="import-file"
        name="importFile"
        type="file"
        accept=".xlsx,.xls,.csv"
        multiple
        hidden
        onChange={handleInputChange}
        aria-label={t('Unggah file ekspor TikTok Shop')}
      />
    </div>
  );
}
