import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { loadSession, saveSession } from '../utils/local-data.js';
import { NAV_ITEMS, ROLES } from '../utils/constants.js';
import { useData } from './DataContext.jsx';
import { simulateLatency } from '../services/api.js';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const { users, touchLogin, rolePermissions } = useData();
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
        throw new Error('Akun dinonaktifkan. Hubungi Superadmin.');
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

  const can = useCallback(
    (permission) => {
      if (!user) {
        return false;
      }
      if (user.role === ROLES.SUPERADMIN) {
        return true;
      }
      // Izin khusus per anggota menimpa pengaturan peran bila ada.
      if (Array.isArray(user.permissions)) {
        return user.permissions.includes(permission);
      }
      return (rolePermissions?.[user.role] || []).includes(permission);
    },
    [user, rolePermissions],
  );

  const canAccess = useCallback(
    (path) => {
      if (!user) {
        return false;
      }
      const item = NAV_ITEMS.find((nav) => nav.path === path);
      return !item || can(item.permission);
    },
    [user, can],
  );

  const menu = useMemo(
    () => NAV_ITEMS.filter((item) => can(item.permission)),
    [can],
  );

  const value = useMemo(
    () => ({
      user,
      login,
      logout,
      can,
      canAccess,
      menu,
      rolePermissions,
      isSuperadmin: user?.role === ROLES.SUPERADMIN,
    }),
    [user, login, logout, can, canAccess, menu, rolePermissions],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
