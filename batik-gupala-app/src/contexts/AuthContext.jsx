import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { loadSession, saveSession } from '../utils/local-data.js';
import { NAV_ITEMS, PERMISSIONS } from '../utils/constants.js';
import { useData } from './DataContext.jsx';
import { simulateLatency } from '../services/api.js';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const { users, touchLogin } = useData();
  const [session, setSession] = useState(() => loadSession());

  // Data pengguna selalu dibaca dari daftar anggota agar nama dan foto profil tersinkron.
  const user = useMemo(() => {
    if (!session) {
      return null;
    }
    return (
      users.find((item) => item.id === session.id && item.status !== 'Nonaktif') || null
    );
  }, [session, users]);

  const login = useCallback(
    async (email, password) => {
      await simulateLatency(600);
      const found = users.find(
        (item) => item.email.toLowerCase() === email.trim().toLowerCase(),
      );
      if (!found || found.password !== password) {
        throw new Error('Email atau kata sandi salah.');
      }
      if (found.status === 'Nonaktif') {
        throw new Error('Akun dinonaktifkan. Hubungi Executive.');
      }
      const nextSession = { id: found.id };
      saveSession(nextSession);
      setSession(nextSession);
      touchLogin(found.id);
      return found;
    },
    [users, touchLogin],
  );

  const logout = useCallback(() => {
    saveSession(null);
    setSession(null);
  }, []);

  const canAccess = useCallback(
    (path) => {
      if (!user) {
        return false;
      }
      const item = NAV_ITEMS.find((nav) => nav.path === path);
      return !item || item.roles.includes(user.role);
    },
    [user],
  );

  const can = useCallback(
    (permission) => Boolean(user) && (PERMISSIONS[permission] || []).includes(user.role),
    [user],
  );

  const menu = useMemo(
    () => NAV_ITEMS.filter((item) => user && item.roles.includes(user.role)),
    [user],
  );

  const value = useMemo(
    () => ({ user, login, logout, can, canAccess, menu }),
    [user, login, logout, can, canAccess, menu],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
