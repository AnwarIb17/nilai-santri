import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Check, Eye, EyeOff, KeyRound, LockKeyhole, ShieldCheck, Sparkles, User } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { rapikanPesanError } from '../lib/backend';
import { DEMO_ACCOUNTS } from '../lib/demoSeed';
import { BrandMark } from '../components/ui';

export default function Login() {
  const { login, mode } = useApp();
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showSetup, setShowSetup] = useState(false);

  const masuk = async (usernameInput: string, passwordInput: string, kunci: string) => {
    setError(null);
    setLoading(kunci);
    try {
      await login(usernameInput, passwordInput);
      navigate('/ringkasan', { replace: true });
    } catch (e) {
      setError(rapikanPesanError(e));
    } finally {
      setLoading(null);
    }
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password) {
      setError('Username dan kata sandi wajib diisi.');
      return;
    }
    void masuk(username, password, 'form');
  };

  return (
    <div className="login">
      <section className="login-art">
        <div className="login-brand">
          <BrandMark gold />
          <span>Nilai Santri</span>
        </div>
        <div className="login-hero">
          <div className="login-kicker">Sistem Penilaian Pondok Pesantren</div>
          <h1>
            Setiap nilai adalah <em>amanah</em> yang terukur.
          </h1>
          <p>
            Catat ulangan bulanan, ajukan persetujuan, dan pantau perkembangan santri.
          </p>
          <div className="login-points">
            <div className="login-point">
              <span className="dot">
                <Check size={12} />
              </span>
              <span>Input nilai per kelas, mapel, dan bulan oleh guru yang mengajar.</span>
            </div>
            <div className="login-point">
              <span className="dot">
                <Check size={12} />
              </span>
              <span>Persetujuan admin sebelum nilai masuk rekap dan ranking.</span>
            </div>
            <div className="login-point">
              <span className="dot">
                <Check size={12} />
              </span>
              <span>Ranking adil untuk santri aktif, lengkap dengan riwayat perubahan.</span>
            </div>
          </div>
        </div>
        <div className="login-art-foot">
          <span>Admin</span>
          <span>Guru</span>
          <span>Wali Kelas</span>
          <span>Pimpinan Pondok</span>
        </div>
      </section>

      <section className="login-panel">
        <div className="login-box">
          <div className="login-mobile-brand">
            <BrandMark />
            <span>Nilai Santri</span>
          </div>
          <div className="eyebrow">Selamat datang</div>
          <h2>Masuk ke akun Anda</h2>
          <p className="lead">Gunakan username dan kata sandi yang diberikan admin pesantren.</p>

          <form className="login-form" onSubmit={onSubmit} noValidate>
            <div className="field">
              <label htmlFor="login-username">Username</label>
              <div className="pw-wrap">
                <User size={16} style={{ position: 'absolute', left: 13, top: '50%', transform: 'translateY(-50%)', color: 'var(--muted-2)' }} />
                <input
                  id="login-username"
                  type="text"
                  className="input"
                  style={{ paddingLeft: 38, height: 46 }}
                  placeholder="username"
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  disabled={loading !== null}
                />
              </div>
            </div>
            <div className="field">
              <label htmlFor="login-password">Kata sandi</label>
              <div className="pw-wrap">
                <LockKeyhole size={16} style={{ position: 'absolute', left: 13, top: '50%', transform: 'translateY(-50%)', color: 'var(--muted-2)' }} />
                <input
                  id="login-password"
                  type={showPw ? 'text' : 'password'}
                  className="input"
                  style={{ paddingLeft: 38, height: 46 }}
                  placeholder="Masukkan kata sandi"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={loading !== null}
                />
                <button
                  type="button"
                  className="pw-toggle"
                  onClick={() => setShowPw((v) => !v)}
                  aria-label={showPw ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                  tabIndex={-1}
                >
                  {showPw ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
            </div>
            {error && (
              <div className="form-error" role="alert">
                {error}
              </div>
            )}
            <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={loading !== null}>
              {loading === 'form' ? <span className="loader" /> : <KeyRound size={17} />}
              {loading === 'form' ? 'Memeriksa akun…' : 'Masuk'}
              {loading !== 'form' && <ArrowRight size={17} />}
            </button>
          </form>

          {mode === 'local' && (
            <>
              <div className="demo-box">
                <div className="demo-box-head">
                  <strong>
                    <Sparkles size={14} style={{ color: 'var(--gold-600)' }} /> Akun demo — data lokal
                  </strong>
                  <span className="badge badge-gold">Tanpa Supabase</span>
                </div>
                <div className="demo-accounts">
                  {DEMO_ACCOUNTS.map((akun, idx) => {
                    const kunci = `demo-${idx}`;
                    const dotClass = ['', 'guru', 'wali', 'pimpinan'][idx] ?? '';
                    return (
                      <button
                        key={akun.username}
                        type="button"
                        className="demo-account"
                        disabled={loading !== null}
                        aria-label={`Masuk cepat sebagai ${akun.role}: ${akun.nama}`}
                        title={`${akun.username} · kata sandi ${akun.password}`}
                        onClick={() => {
                          setUsername(akun.username);
                          setPassword(akun.password);
                          void masuk(akun.username, akun.password, kunci);
                        }}
                      >
                        <span className={`role-dot ${dotClass}`} />
                        <span className="who">
                          <strong>{akun.role}</strong>
                          <span>{akun.nama}</span>
                        </span>
                        {loading === kunci ? <span className="loader" /> : <ArrowRight size={15} className="demo-go" />}
                      </button>
                    );
                  })}
                </div>
                <div className="hint" style={{ marginTop: 9 }}>
                  Klik salah satu akun untuk langsung masuk tanpa mengetik sandi.
                </div>
              </div>

              <div className="setup-note">
                <strong>Mode data lokal.</strong> Data contoh tersimpan di browser ini.
                <button type="button" className="link-btn" style={{ marginLeft: 4 }} onClick={() => setShowSetup((v) => !v)}>
                  {showSetup ? 'Sembunyikan petunjuk' : 'Petunjuk Supabase'}
                </button>
                {showSetup && (
                  <ol>
                    <li>Buat project di supabase.com.</li>
                    <li>
                      Jalankan <code>supabase/schema.sql</code> di SQL Editor.
                    </li>
                    <li>Buat user admin pertama di Authentication, lalu daftarkan profilnya sesuai petunjuk di akhir file SQL.</li>
                    <li>
                      Deploy edge function: <code>supabase functions deploy admin-users</code>.
                    </li>
                    <li>
                      Salin <code>.env.example</code> menjadi <code>.env</code>. Isi <code>VITE_SUPABASE_URL</code> dan{' '}
                      <code>VITE_SUPABASE_ANON_KEY</code> (anon key saja).
                    </li>
                    <li>
                      Jalankan ulang <code>npm run dev</code> atau <code>npm run build</code>.
                    </li>
                  </ol>
                )}
              </div>
            </>
          )}

          {mode === 'supabase' && (
            <div className="alert alert-info" style={{ marginTop: 22 }}>
              <ShieldCheck size={17} />
              <span>
                Terhubung ke <strong>Supabase</strong>. Sesi Anda diamankan dengan Supabase Auth.
              </span>
            </div>
          )}

          <p className="hint" style={{ textAlign: 'center', marginTop: 20 }}>
            Lupa kata sandi? Hubungi admin pesantren untuk reset akun.
          </p>
        </div>
      </section>
    </div>
  );
}
