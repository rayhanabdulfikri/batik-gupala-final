import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Ambil data dari API saat komponen tampil dan setiap kali `deps` berubah.
 * `fetcher` mengembalikan respons { status, data, meta? }; hook menyimpan data dan meta-nya.
 * Respons yang datang terlambat (deps sudah berganti) diabaikan.
 */
export default function useApiQuery(fetcher, deps = []) {
  const [state, setState] = useState({
    data: null,
    meta: null,
    error: null,
    isLoading: true,
  });
  const requestId = useRef(0);
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  const reload = useCallback(async () => {
    const id = ++requestId.current;
    setState((current) => ({ ...current, isLoading: true, error: null }));
    try {
      const response = await fetcherRef.current();
      if (id === requestId.current) {
        setState({
          data: response?.data ?? null,
          meta: response?.meta ?? null,
          error: null,
          isLoading: false,
        });
      }
    } catch (error) {
      if (id === requestId.current) {
        setState((current) => ({ ...current, error, isLoading: false }));
      }
    }
  }, []);

  useEffect(() => {
    reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return { ...state, reload };
}
