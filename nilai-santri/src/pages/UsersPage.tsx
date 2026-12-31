import { useMemo, useState } from 'react';
import { Ban, CheckCircle2, Info, KeyRound, Pencil, Plus, ShieldCheck, UserCog, UserPlus, UsersRound } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { api } from '../lib/api';
import { rapikanPesanError } from '../lib/backend';
import { formatTanggal, ROLE_LABEL } from '../lib/format';
import type { Profile, Role } from '../types';
import { Avatar, Badge, Modal, PageHead } from '../components/ui';

const URUTAN_ROLE: Record<Role, number> = { admin: 0, guru: 1, wali_kelas: 2, pimpinan: 3 };
const TONE_ROLE: Record<Role, 'green' | 'gold' | 'blue' | 'violet'> = {
  admin: 'green',
  guru: 'gold',
  wali_kelas: 'blue',
  pimpinan: 'violet',
};

interface FormAkun {
  nama: string;
  username: string;
  password: string;
  role: 'guru' | 'wali_kelas' | 'pimpinan';
}

export default function UsersPage() {
  const { workspace, profile, refresh, notify, mode } = useApp();
  const [buatOpen, setBuatOpen] = useState(false);
  const [form, setForm] = useState<FormAkun>({ nama: '', username: '', password: '', role: 'guru' });
  const [buatError, setBuatError] = useState<string | null>(null);
  const [membuat, setMembuat] = useState(false);

  const [resetTarget, setResetTarget] = useState<Profile | null>(null);
  const [passwordBaru, setPasswordBaru] = useState('');
  const [resetError, setResetError] = useState<string | null>(null);
  const [mereset, setMereset] = useState(false);

  const [editTarget, setEditTarget] = useState<Profile | null>(null);
  const [editNama, setEditNama] = useState('');
  const [editUsername, setEditUsername] = useState('');
  const [editError, setEditError] = useState<string | null>(null);
  const [mengedit, setMengedit] = useState(false);

  const [aktifTarget, setAktifTarget] = useState<{ profil: Profile; active: boolean } | null>(null);
  const [aktifError, setAktifError] = useState<string | null>(null);
  const [memproses, setMemproses] = useState(false);

  const daftar = useMemo(
    () =>
      [...workspace.profiles].sort(
        (a, b) => URUTAN_ROLE[a.role] - URUTAN_ROLE[b.role] || a.nama.localeCompare(b.nama, 'id'),
      ),
    [workspace.profiles],
  );

  const bukaBuat = () => {
    setForm({ nama: '', username: '', password: '', role: 'guru' });
    setBuatError(null);
    setBuatOpen(true);
  };

  const buatAkun = async () => {
    setBuatError(null);
    if (!form.nama.trim()) return setBuatError('Nama wajib diisi.');
    if (!/^[a-z0-9_.-]{3,30}$/.test(form.username.trim().toLowerCase())) return setBuatError('Username harus 3-30 karakter (huruf, angka, titik, garis bawah, atau garis).');
    if (form.password.length < 6) return setBuatError('Kata sandi minimal 6 karakter.');
    setMembuat(true);
    try {
      await api.adminCreateUser({
        nama: form.nama.trim(),
        username: form.username.trim().toLowerCase(),
        password: form.password,
        role: form.role,
      });
      await refresh();
      notify('success', `Akun ${ROLE_LABEL[form.role]} untuk ${form.nama.trim()} berhasil dibuat.`);
      setBuatOpen(false);
    } catch (e) {
      setBuatError(rapikanPesanError(e));
    } finally {
      setMembuat(false);
    }
  };

  const bukaReset = (p: Profile) => {
    setResetTarget(p);
    setPasswordBaru('');
    setResetError(null);
  };

  const resetSandi = async () => {
    if (!resetTarget) return;
    setResetError(null);
    if (passwordBaru.length < 6) return setResetError('Kata sandi minimal 6 karakter.');
    setMereset(true);
    try {
      await api.adminResetPassword(resetTarget.id, passwordBaru);
      notify('success', `Kata sandi akun ${resetTarget.nama} berhasil direset. Sampaikan kata sandi baru kepada yang bersangkutan.`);
      setResetTarget(null);
    } catch (e) {
      setResetError(rapikanPesanError(e));
    } finally {
      setMereset(false);
    }
  };

  const bukaEdit = (p: Profile) => {
    setEditTarget(p);
    setEditNama(p.nama);
    setEditUsername(p.username);
    setEditError(null);
  };

  const simpanEdit = async () => {
    if (!editTarget) return;
    setEditError(null);
    const nama = editNama.trim();
    const username = editUsername.trim().toLowerCase();
    if (!nama) return setEditError('Nama wajib diisi.');
    if (!/^[a-z0-9_.-]{3,30}$/.test(username)) return setEditError('Username harus 3-30 karakter (huruf, angka, titik, garis bawah, atau garis).');
    setMengedit(true);
    try {
      await api.adminUpdateUser(editTarget.id, { nama, username });
      await refresh();
      notify('success', `Data akun ${nama} berhasil diubah.`);
      setEditTarget(null);
    } catch (e) {
      setEditError(rapikanPesanError(e));
    } finally {
      setMengedit(false);
    }
  };

  const ubahStatusAkun = async () => {
    if (!aktifTarget) return;
    setAktifError(null);
    setMemproses(true);
    try {
      await api.adminSetUserActive(aktifTarget.profil.id, aktifTarget.active);
      await refresh();
      notify('success', aktifTarget.active ? `Akun ${aktifTarget.profil.nama} diaktifkan kembali.` : `Akun ${aktifTarget.profil.nama} dinonaktifkan dan tidak dapat masuk lagi.`);
      setAktifTarget(null);
    } catch (e) {
      setAktifError(rapikanPesanError(e));
    } finally {
      setMemproses(false);
    }
  };

  const jumlah = (role: Role) => workspace.profiles.filter((p) => p.role === role).length;

  return (
    <>
      <PageHead
        eyebrow="Administrasi"
        title="Akun Pengguna"
        subtitle="Kelola akun pengguna."
        actions={
          <button type="button" className="btn btn-primary" onClick={bukaBuat}>
            <UserPlus size={16} /> Tambah Akun
          </button>
        }
      />

      <div className="stat-grid">
        <div className="stat-card">
          <div className="stat-top"><span className="stat-label">Total Akun</span><span className="stat-ic"><UsersRound size={17} /></span></div>
          <div className="stat-value">{daftar.length}</div>
          <div className="stat-foot">{daftar.filter((p) => p.aktif).length} aktif · {daftar.filter((p) => !p.aktif).length} nonaktif</div>
        </div>
        <div className="stat-card">
          <div className="stat-top"><span className="stat-label">Guru</span><span className="stat-ic gold"><UserCog size={17} /></span></div>
          <div className="stat-value">{jumlah('guru')}</div>
          <div className="stat-foot">Penginput nilai</div>
        </div>
        <div className="stat-card">
          <div className="stat-top"><span className="stat-label">Wali Kelas</span><span className="stat-ic blue"><UserCog size={17} /></span></div>
          <div className="stat-value">{jumlah('wali_kelas')}</div>
          <div className="stat-foot">Pemantau ranking & pengaju santri</div>
        </div>
        <div className="stat-card">
          <div className="stat-top"><span className="stat-label">Pimpinan</span><span className="stat-ic violet"><ShieldCheck size={17} /></span></div>
          <div className="stat-value">{jumlah('pimpinan')}</div>
          <div className="stat-foot">Akses baca saja</div>
        </div>
      </div>

      {mode === 'supabase' && (
        <div className="alert alert-info mb-3">
          <ShieldCheck size={17} />
          <div>
            Pembuatan akun, reset kata sandi, dan penonaktifan di Supabase diproses oleh edge function <strong>admin-users</strong>{' '}
            di server. Service role key tidak pernah dikirim ke browser. Pastikan fungsi sudah di-deploy.
          </div>
        </div>
      )}

      <div className="card card-pad">
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Nama & Username</th>
                <th>Role</th>
                <th>Status</th>
                <th>Dibuat</th>
                <th style={{ width: 220 }}>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {daftar.map((p) => (
                <tr key={p.id}>
                  <td>
                    <div className="cell-person">
                      <Avatar nama={p.nama} gold={p.role === 'pimpinan'} />
                      <div>
                        <span className="strong">{p.nama}</span>
                        <span className="sub">@{p.username}</span>
                      </div>
                    </div>
                  </td>
                  <td>
                    <Badge tone={TONE_ROLE[p.role]}>{ROLE_LABEL[p.role]}</Badge>
                  </td>
                  <td>
                    <Badge tone={p.aktif ? 'green' : 'gray'}>{p.aktif ? 'Aktif' : 'Nonaktif'}</Badge>
                  </td>
                  <td className="nowrap">{formatTanggal(p.created_at)}</td>
                  <td>
                    {p.role === 'admin' ? (
                      <span className="hint">{p.id === profile?.id ? 'Akun Anda (admin utama)' : 'Akun admin tidak diubah dari halaman ini'}</span>
                    ) : (
                      <div className="table-actions">
                        <button type="button" className="btn btn-secondary btn-sm" onClick={() => bukaEdit(p)}>
                          <Pencil size={13} /> Edit
                        </button>
                        <button type="button" className="btn btn-secondary btn-sm" onClick={() => bukaReset(p)}>
                          <KeyRound size={13} /> Reset Sandi
                        </button>
                        {p.aktif ? (
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            onClick={() => { setAktifTarget({ profil: p, active: false }); setAktifError(null); }}
                          >
                            <Ban size={13} /> Nonaktifkan
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => { setAktifTarget({ profil: p, active: true }); setAktifError(null); }}
                          >
                            <CheckCircle2 size={13} /> Aktifkan
                          </button>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="hint mt-3">
          Akun yang dinonaktifkan tidak dapat masuk dan tidak dapat memakai fungsi aplikasi. Riwayat dan data yang pernah dibuat
          tetap tersimpan. Akun guru dan wali kelas yang nonaktif tidak dapat dipilih pada pemetaan atau wali kelas.
        </p>
      </div>

      {/* Tambah akun */}
      <Modal
        open={buatOpen}
        onClose={() => { if (!membuat) setBuatOpen(false); }}
        title="Tambah Akun Pengguna"
        subtitle="Akun langsung aktif."
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setBuatOpen(false)} disabled={membuat}>
              Batal
            </button>
            <button type="button" className="btn btn-primary" onClick={() => void buatAkun()} disabled={membuat}>
              {membuat ? <span className="loader" /> : <Plus size={15} />}
              {membuat ? 'Membuat akun…' : 'Buat Akun'}
            </button>
          </>
        }
      >
        <div className="form-grid">
          <div className="field span-2">
            <label htmlFor="u-nama">Nama lengkap <span className="req">*</span></label>
            <input id="u-nama" className="input" placeholder="Contoh: Ust. Muhammad Rizki, S.Pd." value={form.nama} onChange={(e) => setForm({ ...form, nama: e.target.value })} disabled={membuat} />
          </div>
          <div className="field">
            <label htmlFor="u-username">Username <span className="req">*</span></label>
            <input id="u-username" type="text" className="input" placeholder="contoh: ust.rizki" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} disabled={membuat} autoComplete="off" />
          </div>
          <div className="field">
            <label htmlFor="u-role">Role <span className="req">*</span></label>
            <select id="u-role" className="select" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as FormAkun['role'] })} disabled={membuat}>
              <option value="guru">Guru</option>
              <option value="wali_kelas">Wali Kelas</option>
              <option value="pimpinan">Pimpinan Pondok</option>
            </select>
          </div>
          <div className="field span-2">
            <label htmlFor="u-pass">Kata sandi awal <span className="req">*</span></label>
            <input id="u-pass" type="text" className="input" placeholder="Minimal 6 karakter" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} disabled={membuat} autoComplete="new-password" />
            <span className="hint">Bagikan kata sandi ini kepada pemilik akun. Mereka dapat meminta reset kapan saja. Role admin tidak dibuat dari halaman ini.</span>
          </div>
        </div>
        <div className="note-box">
          <Info size={13} style={{ verticalAlign: -2, marginRight: 4 }} />
          {form.role === 'guru' && 'Guru hanya dapat menginput nilai untuk kelas dan mapel yang dipetakan admin.'}
          {form.role === 'wali_kelas' && 'Wali kelas dapat melihat ranking kelasnya dan mengajukan perubahan data santri kepada admin.'}
          {form.role === 'pimpinan' && 'Pimpinan pondok hanya dapat membaca ranking, rekap, status persetujuan, data santri, dan riwayat.'}
        </div>
        {buatError && <div className="form-error">{buatError}</div>}
      </Modal>

      {/* Edit akun */}
      <Modal
        open={editTarget !== null}
        onClose={() => { if (!mengedit) setEditTarget(null); }}
        title="Edit Akun"
        subtitle={editTarget ? `@${editTarget.username}` : undefined}
        size="narrow"
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setEditTarget(null)} disabled={mengedit}>
              Batal
            </button>
            <button type="button" className="btn btn-primary" onClick={() => void simpanEdit()} disabled={mengedit}>
              {mengedit ? <span className="loader" /> : <Pencil size={15} />}
              {mengedit ? 'Menyimpan…' : 'Simpan Perubahan'}
            </button>
          </>
        }
      >
        <div className="field">
          <label htmlFor="edit-nama">Nama lengkap <span className="req">*</span></label>
          <input id="edit-nama" className="input" value={editNama} onChange={(e) => setEditNama(e.target.value)} disabled={mengedit} />
        </div>
        <div className="field">
          <label htmlFor="edit-username">Username <span className="req">*</span></label>
          <input id="edit-username" type="text" className="input" value={editUsername} onChange={(e) => setEditUsername(e.target.value)} disabled={mengedit} autoComplete="off" />
          <span className="hint">3-30 karakter: huruf, angka, titik, garis bawah, atau garis.</span>
        </div>
        {editError && <div className="form-error">{editError}</div>}
      </Modal>

      {/* Reset sandi */}
      <Modal
        open={resetTarget !== null}
        onClose={() => { if (!mereset) setResetTarget(null); }}
        title="Reset Kata Sandi"
        subtitle={resetTarget ? `${resetTarget.nama} · @${resetTarget.username}` : undefined}
        size="narrow"
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setResetTarget(null)} disabled={mereset}>
              Batal
            </button>
            <button type="button" className="btn btn-primary" onClick={() => void resetSandi()} disabled={mereset}>
              {mereset ? <span className="loader" /> : <KeyRound size={15} />}
              {mereset ? 'Mereset…' : 'Reset Kata Sandi'}
            </button>
          </>
        }
      >
        <div className="alert alert-warn">
          <Info size={17} />
          <div>Kata sandi lama langsung tidak berlaku. Sampaikan kata sandi baru kepada pemilik akun secara aman.</div>
        </div>
        <div className="field">
          <label htmlFor="reset-pass">Kata sandi baru <span className="req">*</span></label>
          <input id="reset-pass" type="text" className="input" placeholder="Minimal 6 karakter" value={passwordBaru} onChange={(e) => setPasswordBaru(e.target.value)} disabled={mereset} autoComplete="new-password" />
          <span className="hint">Minimal 6 karakter. Gunakan kombinasi yang tidak mudah ditebak.</span>
        </div>
        {resetError && <div className="form-error">{resetError}</div>}
      </Modal>

      {/* Aktif / nonaktif */}
      <Modal
        open={aktifTarget !== null}
        onClose={() => { if (!memproses) setAktifTarget(null); }}
        title={aktifTarget?.active ? 'Aktifkan kembali akun?' : 'Nonaktifkan akun?'}
        subtitle={aktifTarget ? `${aktifTarget.profil.nama} · ${ROLE_LABEL[aktifTarget.profil.role]}` : undefined}
        size="narrow"
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setAktifTarget(null)} disabled={memproses}>
              Batal
            </button>
            <button type="button" className={aktifTarget?.active ? 'btn btn-primary' : 'btn btn-danger-solid'} onClick={() => void ubahStatusAkun()} disabled={memproses}>
              {memproses ? <span className="loader" /> : aktifTarget?.active ? <CheckCircle2 size={15} /> : <Ban size={15} />}
              {memproses ? 'Memproses…' : aktifTarget?.active ? 'Aktifkan Akun' : 'Nonaktifkan Akun'}
            </button>
          </>
        }
      >
        <div className={`alert ${aktifTarget?.active ? 'alert-info' : 'alert-warn'}`}>
          <Info size={17} />
          <div>
            {aktifTarget?.active
              ? 'Akun akan dapat masuk kembali dan memakai aplikasi sesuai rolenya. Bila sebelumnya dipetakan, pemetaan tetap berlaku.'
              : 'Akun tidak dapat masuk lagi dan semua fungsi aplikasi ditolak untuk akun ini. Data, nilai, dan riwayat yang pernah dibuat tetap tersimpan.'}
          </div>
        </div>
        {aktifError && <div className="form-error">{aktifError}</div>}
      </Modal>
    </>
  );
}
