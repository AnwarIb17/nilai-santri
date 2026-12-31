import { useMemo, useState } from 'react';
import {
  ArrowRight,
  CalendarPlus,
  CalendarRange,
  CheckCircle2,
  Info,
  Lock,
  ShieldAlert,
  Sparkles,
  UsersRound,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { api } from '../lib/api';
import { rapikanPesanError } from '../lib/backend';
import { formatTanggal, formatTanggalWaktu } from '../lib/format';
import { santriAktifDiKelas } from '../lib/ranking';
import { Badge, EmptyState, Modal, PageHead, StatusBadge } from '../components/ui';

export default function AcademicYears() {
  const { workspace, refresh, notify } = useApp();
  const [buatOpen, setBuatOpen] = useState(false);
  const [nama, setNama] = useState('');
  const [salin, setSalin] = useState(true);
  const [sumberSalin, setSumberSalin] = useState('');
  const [buatError, setBuatError] = useState<string | null>(null);
  const [membuat, setMembuat] = useState(false);

  const [tutupTarget, setTutupTarget] = useState<string | null>(null);
  const [tutupError, setTutupError] = useState<string | null>(null);
  const [menutup, setMenutup] = useState(false);

  const [sumberNaik, setSumberNaik] = useState('');

  const tahunUrut = useMemo(
    () =>
      [...workspace.academic_years].sort((a, b) => {
        if (a.status !== b.status) return a.status === 'aktif' ? -1 : 1;
        return b.created_at.localeCompare(a.created_at);
      }),
    [workspace.academic_years],
  );
  const tahunAktif = tahunUrut.find((y) => y.status === 'aktif');
  const tahunDitutup = tahunUrut.filter((y) => y.status === 'ditutup');
  const tahunTutup = tahunUrut.find((y) => y.id === tutupTarget);
  const sumberKenaikan = tahunDitutup.find((y) => y.id === sumberNaik) ?? tahunDitutup[0];

  const kelasTahun = (yearId: string) =>
    workspace.classes
      .filter((c) => c.academic_year_id === yearId)
      .sort((a, b) => a.nama.localeCompare(b.nama, 'id', { numeric: true }));

  const jumlahSantriTahun = (yearId: string) => {
    const ids = new Set(workspace.santri_enrollments.filter((e) => e.academic_year_id === yearId).map((e) => e.santri_id));
    return workspace.santri.filter((s) => ids.has(s.id) && !s.deleted_at).length;
  };
  const jumlahAktifTahun = (yearId: string) => {
    const ids = new Set(workspace.santri_enrollments.filter((e) => e.academic_year_id === yearId).map((e) => e.santri_id));
    return workspace.santri.filter((s) => ids.has(s.id) && s.status === 'aktif' && !s.deleted_at).length;
  };

  const pendingTahun = (yearId: string) => {
    const a = workspace.grade_submissions.filter((s) => s.academic_year_id === yearId && s.status === 'menunggu').length;
    const b = workspace.grade_change_requests.filter((r) => r.academic_year_id === yearId && r.status === 'menunggu').length;
    const c = workspace.santri_requests.filter((r) => r.academic_year_id === yearId && r.status === 'menunggu').length;
    return a + b + c;
  };

  const bukaBuat = () => {
    setNama('');
    setSalin(true);
    setSumberSalin(tahunDitutup[0]?.id ?? '');
    setBuatError(null);
    setBuatOpen(true);
  };

  const buatTahun = async () => {
    setBuatError(null);
    if (!nama.trim()) return setBuatError('Nama tahun ajaran wajib diisi. Contoh: 2027-2028.');
    setMembuat(true);
    try {
      await api.adminCreateAcademicYear({
        nama: nama.trim(),
        copy_from: salin ? sumberSalin || tahunDitutup[0]?.id || null : null,
      });
      await refresh();
      notify('success', `Tahun ajaran ${nama.trim()} dibuat dan menjadi tahun ajaran aktif.`);
      setBuatOpen(false);
    } catch (e) {
      setBuatError(rapikanPesanError(e));
    } finally {
      setMembuat(false);
    }
  };

  const tutupTahun = async () => {
    if (!tutupTarget) return;
    setTutupError(null);
    setMenutup(true);
    try {
      await api.adminCloseAcademicYear(tutupTarget);
      await refresh();
      notify('success', `Tahun ajaran ${tahunTutup?.nama ?? ''} ditutup dan difinalisasi. Nilai tidak dapat diubah lagi.`);
      setTutupTarget(null);
    } catch (e) {
      setTutupError(rapikanPesanError(e));
    } finally {
      setMenutup(false);
    }
  };

  const santriAktifBaru = tahunAktif ? jumlahAktifTahun(tahunAktif.id) : 0;

  return (
    <>
      <PageHead
        eyebrow="Kalender akademik"
        title="Tahun Ajaran"
        subtitle="Tahun ajaran dan kenaikan kelas."
        actions={
          <button type="button" className="btn btn-primary" onClick={bukaBuat} disabled={Boolean(tahunAktif)} title={tahunAktif ? 'Tutup tahun ajaran aktif terlebih dahulu' : undefined}>
            <CalendarPlus size={16} /> Buat Tahun Ajaran Baru
          </button>
        }
      />

      {tahunAktif && (
        <div className="alert alert-info mb-3">
          <Info size={17} />
          <div>
            Tahun ajaran <strong>{tahunAktif.nama}</strong> masih aktif. Tutup dan finalisasi terlebih dahulu sebelum membuat tahun
            ajaran baru. Tahun ajaran tidak harus 12 bulan; sesuaikan dengan durasi belajar pondok.
          </div>
        </div>
      )}

      {tahunUrut.length === 0 ? (
        <div className="card card-pad">
          <EmptyState
            icon={<CalendarRange size={22} />}
            title="Belum ada tahun ajaran"
            text="Buat tahun ajaran pertama, misalnya 2026-2027, untuk mulai mengelola kelas, santri, dan nilai."
            action={
              <button type="button" className="btn btn-primary" onClick={bukaBuat}>
                <CalendarPlus size={15} /> Buat Tahun Ajaran Pertama
              </button>
            }
          />
        </div>
      ) : (
        <div className="grid-2">
          {tahunUrut.map((y) => {
            const kelas = kelasTahun(y.id);
            const waliTerisi = kelas.filter((k) => k.wali_kelas_id).length;
            const pending = pendingTahun(y.id);
            return (
              <div key={y.id} className={`year-card${y.status === 'aktif' ? ' active' : ''}`}>
                <div className="year-card-top">
                  <div>
                    <div className="year-name">{y.nama}</div>
                    <div className="hint" style={{ marginTop: 3 }}>
                      Dibuat {formatTanggal(y.created_at)}
                    </div>
                  </div>
                  <StatusBadge status={y.status} />
                </div>
                <div className="year-stats">
                  <span>
                    <strong>{kelas.length}</strong> kelas
                  </span>
                  <span>
                    <strong>{jumlahSantriTahun(y.id)}</strong> santri terdaftar
                  </span>
                  <span>
                    <strong>{jumlahAktifTahun(y.id)}</strong> aktif
                  </span>
                  <span>
                    <strong>{waliTerisi}</strong> wali kelas
                  </span>
                </div>
                {y.status === 'aktif' ? (
                  <>
                    <div className="note-box">
                      {pending > 0
                        ? `Masih ada ${pending} pengajuan menunggu. Selesaikan atau tolak semuanya sebelum menutup tahun ajaran.`
                        : 'Semua pengajuan sudah diproses. Tahun ajaran siap ditutup dan difinalisasi.'}
                    </div>
                    <div className="flex-between">
                      <span className="hint">Setelah ditutup, nilai tidak bisa diubah lagi.</span>
                      <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        onClick={() => { setTutupTarget(y.id); setTutupError(null); }}
                      >
                        <Lock size={14} /> Tutup & Finalisasi
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="flex-between">
                    <span className="hint">
                      Ditutup {formatTanggal(y.closed_at)}
                      {y.closed_by ? ` oleh ${workspace.profiles.find((p) => p.id === y.closed_by)?.nama ?? 'admin'}` : ''}. Nilai
                      bersifat final.
                    </span>
                    <Badge tone="blue">
                      <Lock size={12} /> Final
                    </Badge>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Kenaikan kelas */}
      {tahunAktif && (
        <div className="card card-pad mt-4">
          <div className="card-head">
            <div>
              <h3>Kenaikan Kelas ke {tahunAktif.nama}</h3>
            </div>
            <Badge tone={santriAktifBaru > 0 ? 'green' : 'amber'}>
              <UsersRound size={12} /> {santriAktifBaru} santri di tahun aktif
            </Badge>
          </div>

          {tahunDitutup.length === 0 ? (
            <EmptyState
              icon={<Sparkles size={22} />}
              title="Belum ada tahun ajaran sebelumnya"
              text="Kenaikan kelas tersedia setelah ada tahun ajaran yang ditutup. Tutup tahun ajaran aktif, buat tahun ajaran baru, lalu kembali ke halaman ini."
            />
          ) : (tahunAktif ? kelasTahun(tahunAktif.id).length === 0 : false) ? (
            <div className="alert alert-warn">
              <ShieldAlert size={17} />
              <div>
                Tahun ajaran <strong>{tahunAktif.nama}</strong> belum memiliki kelas. Buat kelas terlebih dahulu di menu{' '}
                <strong>Kelas &amp; Mapel</strong>, lalu kembali ke sini untuk menaikkan santri.
              </div>
            </div>
          ) : (
            <>
              <div className="field mb-3" style={{ maxWidth: 340 }}>
                <label htmlFor="sumber-naik">Tahun ajaran asal</label>
                <select id="sumber-naik" className="select" value={sumberKenaikan?.id ?? ''} onChange={(e) => { setSumberNaik(e.target.value); }}>
                  {tahunDitutup.map((y) => (
                    <option key={y.id} value={y.id}>
                      {y.nama} (ditutup {formatTanggal(y.closed_at)})
                    </option>
                  ))}
                </select>
              </div>
              {sumberKenaikan && (
                <div className="stack-sm">
                  <div className="alert alert-info">
                    <Info size={17} />
                    <div>
                      Kenaikan kelas tidak otomatis. Wali kelas mengajukan santri yang akan naik melalui menu <strong>Kenaikan Kelas</strong>,
                      lalu admin menyetujui di <strong>Pusat Persetujuan</strong>. Hanya santri yang diajukan dan disetujui yang
                      dinaikkan; santri lain tetap di tahun ajaran asal.
                    </div>
                  </div>
                  {kelasTahun(sumberKenaikan.id).map((asal) => {
                    const jumlah = santriAktifDiKelas(workspace, sumberKenaikan.id, asal.id).length;
                    return (
                      <div key={asal.id} className="mapping-row">
                        <div>
                          <strong style={{ fontSize: 13.5 }}>Kelas {asal.nama}</strong>
                          <div className="hint">
                            {sumberKenaikan.nama} · {jumlah} santri aktif
                          </div>
                        </div>
                        <ArrowRight size={17} color="var(--muted-2)" />
                        <div className="hint" style={{ flex: 1 }}>
                          Kenaikan diajukan oleh wali kelas dan diproses di Pusat Persetujuan.
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Modal buat tahun ajaran */}
      <Modal
        open={buatOpen}
        onClose={() => { if (!membuat) setBuatOpen(false); }}
        title="Buat Tahun Ajaran Baru"
        subtitle="Tahun ajaran baru menjadi aktif."
        size="narrow"
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setBuatOpen(false)} disabled={membuat}>
              Batal
            </button>
            <button type="button" className="btn btn-primary" onClick={() => void buatTahun()} disabled={membuat || Boolean(tahunAktif)}>
              {membuat ? <span className="loader" /> : <CalendarPlus size={15} />}
              {membuat ? 'Membuat…' : 'Buat & Aktifkan'}
            </button>
          </>
        }
      >
        {tahunAktif ? (
          <div className="alert alert-warn">
            <Info size={17} />
            <div>
              Tahun ajaran <strong>{tahunAktif.nama}</strong> masih aktif. Tutup terlebih dahulu sebelum membuat tahun ajaran baru.
            </div>
          </div>
        ) : (
          <>
            <div className="field">
              <label htmlFor="nama-tahun">Nama tahun ajaran <span className="req">*</span></label>
              <input id="nama-tahun" className="input" placeholder="Contoh: 2027-2028" value={nama} onChange={(e) => setNama(e.target.value)} disabled={membuat} />
              <span className="hint">Nama harus unik. Format bebas, umumnya rentang tahun, misalnya 2027-2028.</span>
            </div>
            <label className="mini-item" style={{ cursor: 'pointer', alignItems: 'flex-start' }}>
              <input type="checkbox" checked={salin} onChange={(e) => setSalin(e.target.checked)} disabled={membuat || tahunDitutup.length === 0} style={{ marginTop: 3, accentColor: 'var(--forest-700)' }} />
              <span className="who">
                <strong style={{ whiteSpace: 'normal' }}>Salin daftar kelas dari tahun ajaran sebelumnya</strong>
                <span style={{ whiteSpace: 'normal', lineHeight: 1.5 }}>
                  Hanya nama kelas yang disalin. Wali kelas dan pemetaan guru tidak disalin agar dapat ditentukan ulang untuk tahun
                  ajaran baru.
                </span>
              </span>
            </label>
            {salin && (
              <div className="field">
                <label htmlFor="sumber-salin">Salin kelas dari</label>
                <select id="sumber-salin" className="select" value={sumberSalin || tahunDitutup[0]?.id || ''} onChange={(e) => setSumberSalin(e.target.value)} disabled={membuat || tahunDitutup.length === 0}>
                  {tahunDitutup.length === 0 && <option value="">Belum ada tahun ajaran ditutup</option>}
                  {tahunDitutup.map((y) => (
                    <option key={y.id} value={y.id}>
                      {y.nama} ({kelasTahun(y.id).length} kelas)
                    </option>
                  ))}
                </select>
                {tahunDitutup.length === 0 && <span className="hint">Belum ada kelas yang bisa disalin. Buat kelas manual setelah tahun ajaran baru dibuat.</span>}
              </div>
            )}
            <div className="note-box">
              <CheckCircle2 size={13} style={{ verticalAlign: -2, marginRight: 4 }} />
              Setelah dibuat, petakan wali kelas, pemetaan guru, lalu naikkan santri aktif ke kelas barunya di bagian Kenaikan Kelas.
            </div>
            {buatError && <div className="form-error">{buatError}</div>}
          </>
        )}
      </Modal>

      {/* Modal tutup tahun */}
      <Modal
        open={tutupTarget !== null}
        onClose={() => { if (!menutup) setTutupTarget(null); }}
        title={`Tutup & Finalisasi ${tahunTutup?.nama ?? ''}?`}
        subtitle="Finalisasi tahun ajaran."
        size="narrow"
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setTutupTarget(null)} disabled={menutup}>
              Batal
            </button>
            <button type="button" className="btn btn-danger-solid" onClick={() => void tutupTahun()} disabled={menutup}>
              {menutup ? <span className="loader" /> : <Lock size={15} />}
              {menutup ? 'Menutup…' : 'Tutup & Finalisasi'}
            </button>
          </>
        }
      >
        {tahunTutup && (
          <>
            <div className="alert alert-warn">
              <ShieldAlert size={17} />
              <div>
                Setelah ditutup, <strong>nilai tidak dapat diubah lagi</strong>: guru tidak dapat menyimpan draf, mengirim nilai,
                atau mengajukan perubahan; admin tidak dapat memproses pengajuan nilai. Data tetap dapat dilihat di ranking dan
                rekap sebagai arsip final.
              </div>
            </div>
            <dl className="kv">
              <dt>Kelas</dt>
              <dd>{kelasTahun(tahunTutup.id).length} kelas</dd>
              <dt>Santri aktif</dt>
              <dd>{jumlahAktifTahun(tahunTutup.id)} santri</dd>
              <dt>Nilai disetujui</dt>
              <dd>{workspace.grades.filter((g) => g.academic_year_id === tahunTutup.id).length} nilai</dd>
              <dt>Pengajuan menunggu</dt>
              <dd>
                {pendingTahun(tahunTutup.id) === 0 ? (
                  <Badge tone="green">Tidak ada</Badge>
                ) : (
                  <Badge tone="amber">{pendingTahun(tahunTutup.id)} pengajuan</Badge>
                )}
              </dd>
            </dl>
            {pendingTahun(tahunTutup.id) > 0 && (
              <div className="note-box red">
                Tahun ajaran belum dapat ditutup selama masih ada pengajuan menunggu. Setujui atau tolak semuanya di Pusat
                Persetujuan terlebih dahulu. Waktu penutupan tercatat {formatTanggalWaktu(new Date().toISOString())}.
              </div>
            )}
            {tutupError && <div className="form-error">{tutupError}</div>}
          </>
        )}
      </Modal>
    </>
  );
}
