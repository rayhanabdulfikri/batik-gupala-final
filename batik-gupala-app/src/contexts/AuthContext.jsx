import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { saveSession } from '../utils/local-data.js';
import {
  NAV_ITEMS,
  ROLE_BY_API,
  ROLES,
  SERVER_SUPERADMIN_PERMISSIONS,
} from '../utils/constants.js';
import { useData } from './DataContext.jsx';
import { authApi } from '../services/api.js';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

/*
 * Login memakai Better Auth di Back-End (cookie sesi httpOnly); peran (superadmin/executive)
 * berasal dari server. Profil anggota di browser dengan email yang sama (foto, izin per anggota)
 * tetap dipakai selama Manajemen Pengguna belum tersambung ke API.
 */
export function AuthProvider({ children }) {
  const { users, touchLogin, rolePermissions, hydrateStore } = useData();
  const [account, setAccount] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let active = true;
    authApi
      .getSession()
      .then(async (session) => {
        if (!active) {
          return;
        }
        if (!session?.user) {
          setAccount(null);
          return;
        }
        // Muat data bisnis dari PostgreSQL sebelum dashboard ditampilkan.
        await hydrateStore();
        if (active) {
          setAccount(session.user);
        }
      })
      .catch(() => active && setAccount(null))
      .finally(() => active && setIsLoading(false));
    // Sesi lama versi localStorage tidak dipakai lagi.
    saveSession(null);
    return () => {
      active = false;
    };
  }, [hydrateStore]);

  const findLocalProfile = useCallback(
    (email) =>
      email
        ? users.find(
            (item) =>
              typeof item.email === 'string' &&
              item.email.toLowerCase() === email.toLowerCase(),
          )
        : undefined,
    [users],
  );

  const user = useMemo(() => {
    if (!account) {
      return null;
    }
    const local = findLocalProfile(account.email);
    return {
      ...local,
      id: local?.id ?? account.id,
      serverId: account.id,
      name: account.name,
      email: account.email,
      role: ROLE_BY_API[account.role] ?? account.role,
    };
  }, [account, findLocalProfile]);

  const login = useCallback(
    async (email, password) => {
      await authApi.signIn(email.trim(), password);
      // Ambil sesi agar peran dibaca dari server.
      const session = await authApi.getSession();
      if (!session?.user) {
        throw new Error('Sesi tidak tersimpan. Pastikan browser mengizinkan cookie.');
      }
      setAccount(session.user);
      const local = findLocalProfile(session.user.email);
      if (local) {
        touchLogin(local.id);
      }
      // Ambil data bisnis dari PostgreSQL sebelum dashboard ditampilkan.
      await hydrateStore();
      return session.user;
    },
    [findLocalProfile, touchLogin, hydrateStore],
  );

  const logout = useCallback(async () => {
    setAccount(null);
    try {
      await authApi.signOut();
    } catch {
      // Sesi di server kedaluwarsa sendiri; tampilan sudah keluar.
    }
  }, []);

  // Ambil ulang sesi dari server setelah profil diubah (mis. nama di Akun saya).
  const refresh = useCallback(async () => {
    const session = await authApi.getSession();
    setAccount(session?.user ?? null);
    return session?.user ?? null;
  }, []);

  const can = useCallback(
    (permission) => {
      if (!user) {
        return false;
      }
      if (user.role === ROLES.SUPERADMIN) {
        return true;
      }
      // Server hanya mengizinkan superadmin untuk aksi ini, jadi tidak dapat diberikan ke peran lain.
      if (SERVER_SUPERADMIN_PERMISSIONS.includes(permission)) {
        return false;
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

  const menu = useMemo(() => NAV_ITEMS.filter((item) => can(item.permission)), [can]);

  const value = useMemo(
    () => ({
      user,
      isLoading,
      login,
      logout,
      refresh,
      can,
      canAccess,
      menu,
      rolePermissions,
      isSuperadmin: user?.role === ROLES.SUPERADMIN,
    }),
    [user, isLoading, login, logout, refresh, can, canAccess, menu, rolePermissions],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
