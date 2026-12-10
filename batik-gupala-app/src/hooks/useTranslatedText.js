import { useEffect, useState } from 'react';
import { useLanguage } from '../contexts/LanguageContext.jsx';
import { translateText } from '../services/translate.js';

/*
 * Menerjemahkan teks dinamis (bahasa sumber: Indonesia) ke bahasa aktif.
 * Selama proses atau saat gagal, teks asli ditampilkan.
 */
export default function useTranslatedText(text) {
  const { lang } = useLanguage();
  const [translated, setTranslated] = useState(text);

  useEffect(() => {
    let isActive = true;
    if (lang === 'id') {
      setTranslated(text);
      return undefined;
    }
    translateText(text, lang).then((result) => {
      if (isActive) {
        setTranslated(result);
      }
    });
    return () => {
      isActive = false;
    };
  }, [text, lang]);

  return translated;
}
