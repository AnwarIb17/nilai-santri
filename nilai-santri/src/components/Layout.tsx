import { useMemo, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  BookOpen,
  CalendarRange,
  CheckCheck,
  ClipboardPenLine,
  FilePenLine,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Network,
  Trophy,
  TrendingUp,
  UserCog,
  UsersRound,
  Database,
  Cloud,
  RotateCcw,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ROLE_LABEL } from '../lib/format';
import { Avatar, BrandMark, Modal } from './ui';
import type { Role } from '../types';

interface NavItem {
  to: string;
  label: string;
  icon: typeof LayoutDashboard;
  badge?: number;
  group: string;
}

function navUntuk(role: Role, badge: { approval: number; santri: number }): NavItem[] {
  if (role === 'admin') {
    return [
      { to: '/ringkasan', label: 'Ringkasan', icon: LayoutDashboard, group: 'Utama' },
      { to: '/approval', label: 'Pusat Persetujuan', icon: CheckCheck, badge: badge.approval, group: 'Utama' },
      { to: '/santri', label: 'Data Santri', icon: UsersRound, group: 'Akademik' },
      { to: '/ranking', label: 'Ranking & Rekap', icon: Trophy, group: 'Akademik' },
      { to: '/tahun-ajaran', label: 'Tahun Ajaran', icon: CalendarRange, group: 'Akademik' },
      { to: '/master', label: 'Kelas & Mapel', icon: BookOpen, group: 'Akademik' },
      { to: '/pemetaan', label: 'Pemetaan Guru', icon: Network, group: 'Akademik' },
      { to: '/akun', label: 'Akun Pengguna', icon: UserCog, group: 'Administrasi' },
      { to: '/riwayat', label: 'Riwayat Perubahan', icon: History, group: 'Administrasi' },
    ];
  }
  if (role === 'guru') {
    return [
      { to: '/ringkasan', label: 'Ringkasan', icon: LayoutDashboard, group: 'Utama' },
      { to: '/input-nilai', label: 'Input Nilai', icon: ClipboardPenLine, group: 'Nilai' },
      { to: '/perubahan-nilai', label: 'Perubahan Nilai', icon: FilePenLine, group: 'Nilai' },
    ];
  }
  if (role === 'wali_kelas') {
    return [
      { to: '/ringkasan', label: 'Ringkasan', icon: LayoutDashboard, group: 'Utama' },
      { to: '/ranking', label: 'Ranking Kelas', icon: Trophy, group: 'Kelas Saya' },
      { to: '/santri-saya', label: 'Santri & Pengajuan', icon: UsersRound, badge: badge.santri, group: 'Kelas Saya' },
      { to: '/kenaikan-kelas', label: 'Kenaikan Kelas', icon: TrendingUp, group: 'Kelas Saya' },
    ];
  }
  return [
    { to: '/ringkasan', label: 'Ringkasan', icon: LayoutDashboard, group: 'Pantauan' },
    { to: '/ranking', label: 'Ranking & Rekap', icon: Trophy, group: 'Pantauan' },
    { to: '/approval', label: 'Status Persetujuan', icon: CheckCheck, badge: badge.approval, group: 'Pantauan' },
    { to: '/santri', label: 'Data Santri', icon: UsersRound, group: 'Pantauan' },
    { to: '/riwayat', label: 'Riwayat Perubahan', icon: History, group: 'Pantauan' },
  ];
}

const JUDUL_HALAMAN: Record<string, string> = {
  '/ringkasan': 'Ringkasan',
  '/approval': 'Pusat Persetujuan',
  '/input-nilai': 'Input Nilai',
  '/perubahan-nilai': 'Perubahan Nilai',
  '/ranking': 'Ranking & Rekap',
  '/santri': 'Data Santri',
  '/santri-saya': 'Santri & Pengajuan',
  '/kenaikan-kelas': 'Kenaikan Kelas',
  '/tahun-ajaran': 'Tahun Ajaran',
  '/master': 'Kelas & Mapel',
  '/pemetaan': 'Pemetaan Guru',
  '/akun': 'Akun Pengguna',
  '/riwayat': 'Riwayat Perubahan',
};

export default function Layout() {
  const { profile, workspace, logout, mode, resetDemo, notify } = useApp();
  const [open, setOpen] = useState(false);
  const [petunjuk, setPetunjuk] = useState(false);
  const [mereset, setMereset] = useState(false);
  const location = useLocation();

  const tahunAktif = workspace.academic_years.find((y) => y.status === 'aktif');

  const badge = useMemo(() => {
    const pendingNilai = workspace.grade_submissions.filter((s) => s.status === 'menunggu').length;
    const pendingChange = workspace.grade_change_requests.filter((r) => r.status === 'menunggu').length;
    const pendingSantriAdmin = workspace.santri_requests.filter((r) => r.status === 'menunggu').length;
    const approval = pendingNilai + pendingChange + pendingSantriAdmin;
    const santri =
      profile?.role === 'wali_kelas'
        ? workspace.santri_requests.filter((r) => r.diajukan_oleh === profile.id && r.status === 'menunggu').length
        : 0;
    return { approval, santri };
  }, [workspace, profile]);

  if (!profile) return null;
  const nav = navUntuk(profile.role, badge);
  const groups = [...new Set(nav.map((n) => n.group))];
  const pageTitle = JUDUL_HALAMAN[location.pathname] ?? 'Nilai Santri';

  const handleReset = async () => {
    if (!window.confirm('Kembalikan semua data contoh lokal ke kondisi awal? Perubahan Anda akan hilang.')) return;
    setMereset(true);
    try {
      await resetDemo();
    } catch (e) {
      notify('error', e instanceof Error ? e.message : 'Gagal mereset data.');
    } finally {
      setMereset(false);
    }
  };

  return (
    <div className="app-shell">
      {open && <div className="sidebar-overlay" onClick={() => setOpen(false)} />}
      <aside className={`sidebar${open ? ' open' : ''}`}>
        <div className="sidebar-brand">
          <BrandMark />
          <div>
            <div className="name">Nilai Santri</div>
            <div className="sub">Pondok Pesantren</div>
          </div>
        </div>
        <div className="sidebar-year">
          <span className="ic">
            <CalendarRange size={15} />
          </span>
          <div style={{ minWidth: 0 }}>
            <small>Tahun ajaran</small>
            <strong>{tahunAktif ? tahunAktif.nama : 'Belum ada yang aktif'}</strong>
          </div>
        </div>
        <nav className="sidebar-nav" aria-label="Menu utama">
          {groups.map((group) => (
            <div key={group}>
              <div className="nav-label">{group}</div>
              {nav
                .filter((n) => n.group === group)
                .map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
                      onClick={() => setOpen(false)}
                    >
                      <Icon size={18} />
                      <span>{item.label}</span>
                      {item.badge ? <span className="nav-count">{item.badge}</span> : null}
                    </NavLink>
                  );
                })}
            </div>
          ))}
        </nav>
        <div className="sidebar-user">
          <Avatar nama={profile.nama} gold={profile.role === 'pimpinan'} />
          <div className="who">
            <strong>{profile.nama}</strong>
            <span>{ROLE_LABEL[profile.role]}</span>
          </div>
          <button type="button" className="logout-btn" onClick={() => void logout()} title="Keluar" aria-label="Keluar">
            <LogOut size={17} />
          </button>
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <button type="button" className="menu-btn" onClick={() => setOpen(true)} aria-label="Buka menu">
            <Menu size={19} />
          </button>
          <div className="topbar-title">
            <span className="topbar-crumb-home">Nilai Santri</span>
            <span className="topbar-crumb-sep">/</span>
            <span className="topbar-crumb-page">{pageTitle}</span>
          </div>
          <div className="topbar-spacer" />
          <div className="topbar-user">
            <Avatar nama={profile.nama} />
            <span className="topbar-user-name">{profile.nama.split(' ')[0]}</span>
          </div>
          {tahunAktif && (
            <span className="topbar-pill topbar-year">
              <CalendarRange size={13} /> T.A. {tahunAktif.nama}
            </span>
          )}
          {mode === 'local' ? (
            <button
              type="button"
              className="topbar-pill mode-local"
              onClick={() => setPetunjuk(true)}
              title="Data contoh tersimpan di browser ini. Klik untuk petunjuk menghubungkan Supabase."
              aria-label="Mode data lokal. Buka petunjuk menghubungkan Supabase."
            >
              <Database size={13} /> Data Lokal
            </button>
          ) : (
            <span className="topbar-pill mode-supabase" title="Terhubung ke Supabase">
              <Cloud size={13} /> Supabase
            </span>
          )}
        </header>

        <main className="content">
          <Outlet />
        </main>
      </div>

      <Modal
        open={petunjuk}
        onClose={() => setPetunjuk(false)}
        title="Menghubungkan ke Supabase"
        subtitle="Aplikasi otomatis memakai Supabase setelah kredensial diisi."
        footer={
          <>
            {mode === 'local' && (
              <button type="button" className="btn btn-secondary" onClick={() => void handleReset()} disabled={mereset}>
                <RotateCcw size={15} /> {mereset ? 'Mereset…' : 'Kembalikan data contoh'}
              </button>
            )}
            <button type="button" className="btn btn-primary" onClick={() => setPetunjuk(false)}>
              Mengerti
            </button>
          </>
        }
      >
        <div className="alert alert-warn">
          <Database size={17} />
          <div>
            Saat ini aplikasi berjalan dengan <strong>data contoh lokal</strong> karena <code>VITE_SUPABASE_URL</code> dan{' '}
            <code>VITE_SUPABASE_ANON_KEY</code> belum diisi.
          </div>
        </div>
        <ol style={{ margin: 0, paddingLeft: 19, display: 'grid', gap: 9, fontSize: 13.5, lineHeight: 1.6 }}>
          <li>
            Buat project gratis di <strong>supabase.com</strong>, lalu buka <em>SQL Editor</em> dan jalankan seluruh isi{' '}
            <code>supabase/schema.sql</code>.
          </li>
          <li>
            Buat user admin pertama di <em>Authentication → Users → Add user</em> (centang auto-confirm), lalu jalankan perintah{' '}
            <code>insert into profiles ...</code> yang tertulis di bagian bawah file SQL.
          </li>
          <li>
            Deploy edge function akun: <code>supabase functions deploy admin-users</code>.
          </li>
          <li>
            Salin <code>.env.example</code> menjadi <code>.env</code>, lalu isi <code>VITE_SUPABASE_URL</code> dan{' '}
            <code>VITE_SUPABASE_ANON_KEY</code> dari <em>Project Settings → API</em>.
          </li>
          <li>
            Jalankan ulang <code>npm run dev</code> atau <code>npm run build</code>. Muat ulang halaman; badge mode akan berubah
            menjadi <strong>Supabase</strong>.
          </li>
        </ol>
        <div className="alert alert-info">
          <Cloud size={17} />
          <div>
            Gunakan <strong>anon key</strong> saja di frontend. Jangan pernah menaruh <strong>service_role key</strong> di file{' '}
            <code>.env</code> atau kode React.
          </div>
        </div>
      </Modal>
    </div>
  );
}

