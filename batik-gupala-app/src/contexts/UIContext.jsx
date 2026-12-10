import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import ToastStack from '../components/ToastStack.jsx';
import ConfirmDialog from '../components/ConfirmDialog.jsx';

const UIContext = createContext(null);
export const useUI = () => useContext(UIContext);

export function UIProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const [confirmState, setConfirmState] = useState(null);
  const resolver = useRef(null);

  const dismiss = useCallback((id) => setToasts((t) => t.filter((x) => x.id !== id)), []);
  // type: success | danger | warning | info | loading
  const notify = useCallback(
    (type, title, message = '', duration = 4500) => {
      const id = `${Date.now()}${Math.random()}`;
      setToasts((t) => [...t.slice(-3), { id, type, title, message }]);
      if (duration && type !== 'loading') {
        setTimeout(() => dismiss(id), duration);
      }
      return id;
    },
    [dismiss],
  );

  const confirm = useCallback(
    (opts) =>
      new Promise((resolve) => {
        resolver.current = resolve;
        setConfirmState(opts);
      }),
    [],
  );
  const closeConfirm = (result) => {
    resolver.current?.(result);
    setConfirmState(null);
  };

  const value = useMemo(() => ({ notify, dismiss, confirm }), [notify, dismiss, confirm]);
  return (
    <UIContext.Provider value={value}>
      {children}
      <ToastStack toasts={toasts} onClose={dismiss} />
      <ConfirmDialog state={confirmState} onClose={closeConfirm} />
    </UIContext.Provider>
  );
}
