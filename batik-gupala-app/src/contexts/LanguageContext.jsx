import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { FALLBACK_USD_RATE, fetchExchangeRate } from '../services/api.js';
import { configureFormat } from '../utils/format.js';
import { useData } from './DataContext.jsx';
import { indonesianOverrides } from '../utils/translations.js';

const LanguageContext = createContext(null);
export const useLanguage = () => useContext(LanguageContext);

export function LanguageProvider({ children }) {
  const lang = 'id';
  const { prefs } = useData();
  const [usdRate, setUsdRate] = useState(FALLBACK_USD_RATE);

  useEffect(() => {
    if (prefs.currency !== 'USD') {
      return undefined;
    }
    let isActive = true;
    fetchExchangeRate().then((rate) => {
      if (isActive) {
        setUsdRate(rate);
      }
    });
    return () => {
      isActive = false;
    };
  }, [prefs.currency]);

  // Sinkron saat render agar semua formatter anak komponen langsung memakai nilai terbaru.
  configureFormat({
    lang,
    currency: prefs.currency || 'IDR',
    timeZone: prefs.timezone || 'auto',
    usdRate,
  });

  const setLang = useCallback(() => {}, []);

  const t = useCallback((text, params) => {
    let result = indonesianOverrides[text] || text;
    if (params) {
      Object.entries(params).forEach(([name, value]) => {
        result = result.replaceAll(`{${name}}`, String(value));
      });
    }
    return result;
  }, []);

  const value = useMemo(() => ({ lang, setLang, t }), [lang, setLang, t]);
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}
