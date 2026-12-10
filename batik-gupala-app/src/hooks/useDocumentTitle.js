import { useEffect } from 'react';

export default function useDocumentTitle(title) {
  useEffect(() => {
    document.title = title ? `${title} · Gupala Business Hub` : 'Gupala Business Hub';
  }, [title]);
}
