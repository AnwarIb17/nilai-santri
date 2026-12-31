import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { api, modeAplikasi, supabaseSiap } from '../lib/api';
import { rapikanPesanError } from '../lib/backend';
import { EMPTY_WORKSPACE, type Profile, type Workspace } from '../types';

type ToastKind = 'success' | 'error' | 'info';
interface ToastItem {
  id: number;
  kind: ToastKind;
  message: string;
}

interface AppContextValue {
  profile: Profile | null;
  workspace: Workspace;
  booting: boolean;
  refreshing: boolean;
  mode: 'local' | 'supabase';
  supabaseSiap: boolean;
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
  resetDemo: () => Promise<void>;
  notify: (kind: ToastKind, message: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [workspace, setWorkspace] = useState<Workspace>(EMPTY_WORKSPACE);
  const [booting, setBooting] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const toastId = useRef(0);

  const notify = useCallback((kind: ToastKind, message: string) => {
    const id = ++toastId.current;
    setToasts((prev) => [...prev, { id, kind, message }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, kind === 'error' ? 6000 : 4200);
  }, []);

  useEffect(() => {
    let aktif = true;
    (async () => {
      try {
        const p = await api.getCurrentProfile();
        if (aktif && p) {
          setProfile(p);
          const ws = await api.fetchWorkspace();
          if (aktif) setWorkspace(ws);
        }
      } catch (e) {
        console.error('Gagal memulihkan sesi:', e);
      } finally {
        if (aktif) setBooting(false);
      }
    })();
    return () => {
      aktif = false;
    };
  }, []);

  const login = useCallback(async (username: string, password: string) => {
    const p = await api.signIn(username, password);
    const ws = await api.fetchWorkspace();
    setWorkspace(ws);
    setProfile(p);
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.signOut();
    } finally {
      setProfile(null);
      setWorkspace(EMPTY_WORKSPACE);
    }
  }, []);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const ws = await api.fetchWorkspace();
      setWorkspace(ws);
    } catch (e) {
      notify('error', rapikanPesanError(e));
      throw e;
    } finally {
      setRefreshing(false);
    }
  }, [notify]);

  const resetDemo = useCallback(async () => {
    if (!api.resetDemoData) return;
    await api.resetDemoData();
    await refresh();
    notify('success', 'Data contoh lokal berhasil dikembalikan ke kondisi awal.');
  }, [notify, refresh]);

  const value = useMemo<AppContextValue>(
    () => ({
      profile,
      workspace,
      booting,
      refreshing,
      mode: modeAplikasi,
      supabaseSiap,
      login,
      logout,
      refresh,
      resetDemo,
      notify,
    }),
    [profile, workspace, booting, refreshing, login, logout, refresh, resetDemo, notify],
  );

  return (
    <AppContext.Provider value={value}>
      {children}
      <div className="toast-stack" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.kind}`} role="status">
            {t.kind === 'success' ? <CheckCircle2 size={17} /> : t.kind === 'error' ? <XCircle size={17} /> : <Info size={17} />}
            <span style={{ flex: 1 }}>{t.message}</span>
            <button
              type="button"
              aria-label="Tutup pemberitahuan"
              onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
              style={{ border: 0, background: 'transparent', color: 'inherit', padding: 0, display: 'grid', placeItems: 'center', opacity: 0.75 }}
            >
              <X size={15} />
            </button>
          </div>
        ))}
      </div>
    </AppContext.Provider>
  );
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp harus dipakai di dalam AppProvider.');
  return ctx;
}
