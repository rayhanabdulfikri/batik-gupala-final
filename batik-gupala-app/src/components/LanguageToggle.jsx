import Icon from './Icons.jsx';
import { useLanguage } from '../contexts/LanguageContext.jsx';

export default function LanguageToggle({ className = '' }) {
  const { lang, setLang } = useLanguage();
  const nextLang = lang === 'en' ? 'id' : 'en';
  const code = lang.toUpperCase();
  const label =
    lang === 'en'
      ? `${code} - Language: English. Switch to Bahasa Indonesia`
      : `${code} - Bahasa: Indonesia. Ganti ke English`;
  return (
    <button
      type="button"
      className={`btn gh-topbar-btn gh-icon-text ${className}`}
      onClick={() => setLang(nextLang)}
      aria-label={label}
      title={label}
    >
      <Icon name="language" size={18} />
      <span className="gh-lang-code">{lang.toUpperCase()}</span>
    </button>
  );
}
