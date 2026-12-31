import { useMemo, useState } from 'react';
import { BookOpen, Info, Layers3, Pencil, Plus, ShieldCheck, Trash2, UserCheck } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { api } from '../lib/api';
import { rapikanPesanError } from '../lib/backend';
import type { Kelas, Subject } from '../types';
import { Badge, EmptyState, Modal, PageHead } from '../components/ui';

interface FormKelas {
  id: string | null;
  nama: string;
  wali_kelas_id: string;
}
interface FormMapel {
  id: string | null;
  kode: string;
  nama: string;
}

export default function MasterData() {
  const { workspace, refresh, notify } = useApp();
  const tahunOptions = useMemo(
    () =>
      [...workspace.academic_years].sort((a, b) => {
        if (a.status !== b.status) return a.status === 'aktif' ? -1 : 1;
        return b.created_at.localeCompare(a.created_at);
      }),
    [workspace.academic_years],
  );
  const [tab, setTab] = useState<'kelas' | 'mapel'>('kelas');
  const [tahunId, setTahunId] = useState(() => tahunOptions.find((y) => y.status === 'aktif')?.id ?? tahunOptions[0]?.id ?? '');
  const tahun = tahunOptions.find((y) => y.id === tahunId) ?? tahunOptions[0];
  const bisaUbahKelas = tahun?.status === 'aktif';

  const [kelasFormOpen, setKelasFormOpen] = useState(false);
  const [formKelas, setFormKelas] = useState<FormKelas | null>(null);
  const [kelasError, setKelasError] = useState<string | null>(null);
  const [menyimpanKelas, setMenyimpanKelas] = useState(false);

  const [mapelFormOpen, setMapelFormOpen] = useState(false);
  const [formMapel, setFormMapel] = useState<FormMapel | null>(null);
  const [mapelError, setMapelError] = useState<string | null>(null);
  const [menyimpanMapel, setMenyimpanMapel] = useState(false);

  const [hapusTarget, setHapusTarget] = useState<{ jenis: 'kelas' | 'mapel'; id: string; nama: string } | null>(null);
  const [hapusError, setHapusError] = useState<string | null>(null);
  const [menghapus, setMenghapus] = useState(false);

  const waliAktif = workspace.profiles.filter((p) => p.role === 'wali_kelas' && p.aktif);
  const kelasTahun = tahun
    ? workspace.classes
        .filter((c) => c.academic_year_id === tahun.id)
        .sort((a, b) => a.nama.localeCompare(b.nama, 'id', { numeric: true }))
    : [];

  const waliDalamTahun = new Set(kelasTahun.map((k) => k.wali_kelas_id).filter(Boolean));
  const jumlahSantriKelas = (kelasId: string) =>
    new Set(workspace.santri_enrollments.filter((e) => e.class_id === kelasId).map((e) => e.santri_id)).size;

  const bukaTambahKelas = () => {
    setFormKelas({ id: null, nama: '', wali_kelas_id: '' });
    setKelasError(null);
    setKelasFormOpen(true);
  };
  const bukaEditKelas = (k: Kelas) => {
    setFormKelas({ id: k.id, nama: k.nama, wali_kelas_id: k.wali_kelas_id ?? '' });
    setKelasError(null);
    setKelasFormOpen(true);
  };
  const simpanKelas = async () => {
    if (!formKelas || !tahun) return;
    setKelasError(null);
    if (!formKelas.nama.trim()) return setKelasError('Nama kelas wajib diisi.');
    setMenyimpanKelas(true);
    try {
      await api.adminSaveClass({
        id: formKelas.id,
        academic_year_id: tahun.id,
        nama: formKelas.nama.trim(),
        wali_kelas_id: formKelas.wali_kelas_id || null,
      });
      await refresh();
      notify('success', formKelas.id ? `Kelas ${formKelas.nama.trim()} berhasil diperbarui.` : `Kelas ${formKelas.nama.trim()} berhasil ditambahkan.`);
      setKelasFormOpen(false);
    } catch (e) {
      setKelasError(rapikanPesanError(e));
    } finally {
      setMenyimpanKelas(false);
    }
  };

  const bukaTambahMapel = () => {
    setFormMapel({ id: null, kode: '', nama: '' });
    setMapelError(null);
    setMapelFormOpen(true);
  };
  const bukaEditMapel = (s: Subject) => {
    setFormMapel({ id: s.id, kode: s.kode, nama: s.nama });
    setMapelError(null);
    setMapelFormOpen(true);
  };
  const simpanMapel = async () => {
    if (!formMapel) return;
    setMapelError(null);
    if (!formMapel.kode.trim()) return setMapelError('Kode mapel wajib diisi.');
    if (!formMapel.nama.trim()) return setMapelError('Nama mapel wajib diisi.');
    setMenyimpanMapel(true);
    try {
      await api.adminSaveSubject({ id: formMapel.id, kode: formMapel.kode.trim().toUpperCase(), nama: formMapel.nama.trim() });
      await refresh();
      notify('success', formMapel.id ? `Mata pelajaran ${formMapel.nama.trim()} berhasil diperbarui.` : `Mata pelajaran ${formMapel.nama.trim()} berhasil ditambahkan.`);
      setMapelFormOpen(false);
    } catch (e) {
      setMapelError(rapikanPesanError(e));
    } finally {
      setMenyimpanMapel(false);
    }
  };

  const jalankanHapus = async () => {
    if (!hapusTarget) return;
    setHapusError(null);
    setMenghapus(true);
    try {
      if (hapusTarget.jenis === 'kelas') await api.adminDeleteClass(hapusTarget.id);
      else await api.adminDeleteSubject(hapusTarget.id);
      await refresh();
      notify('success', `${hapusTarget.jenis === 'kelas' ? 'Kelas' : 'Mapel'} ${hapusTarget.nama} dihapus.`);
      setHapusTarget(null);
    } catch (e) {
      setHapusError(rapikanPesanError(e));
    } finally {
      setMenghapus(false);
    }
  };

  const waliOptions = formKelas
    ? waliAktif.filter((p) => !waliDalamTahun.has(p.id) || p.id === formKelas.wali_kelas_id)
    : [];

  return (
    <>
      <PageHead
        eyebrow="Data master"
        title="Kelas & Mapel"
        subtitle="Kelas dan mata pelajaran."
        actions={
          tab === 'kelas' ? (
            <button type="button" className="btn btn-primary" onClick={bukaTambahKelas} disabled={!bisaUbahKelas}>
              <Plus size={16} /> Tambah Kelas
            </button>
          ) : (
            <button type="button" className="btn btn-primary" onClick={bukaTambahMapel}>
              <Plus size={16} /> Tambah Mapel
            </button>
          )
        }
      />

      <div className="flex-between mb-3" style={{ gap: 10 }}>
        <div className="segmented">
          <button type="button" className={tab === 'kelas' ? 'active' : ''} onClick={() => setTab('kelas')}>
            <Layers3 size={13} style={{ verticalAlign: -2, marginRight: 4 }} /> Kelas & Wali <span className="count">{workspace.classes.length}</span>
          </button>
          <button type="button" className={tab === 'mapel' ? 'active' : ''} onClick={() => setTab('mapel')}>
            <BookOpen size={13} style={{ verticalAlign: -2, marginRight: 4 }} /> Mata Pelajaran <span className="count">{workspace.subjects.length}</span>
          </button>
        </div>
      </div>

      {tab === 'kelas' && (
        <>
          {tahun && tahun.status === 'ditutup' && (
            <div className="alert alert-info mb-3">
              <Info size={17} />
              <div>
                Tahun ajaran <strong>{tahun.nama}</strong> sudah ditutup. Kelas hanya dapat dilihat. Pilih tahun ajaran aktif untuk
                menambah atau mengubah kelas dan wali kelas.
              </div>
            </div>
          )}
          <div className="card card-pad">
            <div className="filter-bar">
              <div className="field" style={{ minWidth: 230 }}>
                <label htmlFor="master-tahun" style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' }}>Tahun ajaran</label>
                <select id="master-tahun" className="select" value={tahun?.id ?? ''} onChange={(e) => setTahunId(e.target.value)}>
                  {tahunOptions.map((y) => (
                    <option key={y.id} value={y.id}>
                      T.A. {y.nama} {y.status === 'aktif' ? '(aktif)' : '(ditutup)'}
                    </option>
                  ))}
                </select>
              </div>
              <Badge tone={bisaUbahKelas ? 'green' : 'blue'}>{bisaUbahKelas ? 'Dapat diubah' : 'Hanya baca'}</Badge>
            </div>
            {kelasTahun.length === 0 ? (
              <EmptyState
                icon={<Layers3 size={22} />}
                title={`Belum ada kelas di tahun ajaran ${tahun?.nama ?? ''}`}
                text="Tambahkan kelas seperti 7A, 8A, atau nama kelas sesuai kebiasaan pondok. Wali kelas dapat ditunjuk saat membuat atau mengedit kelas."
                action={
                  bisaUbahKelas ? (
                    <button type="button" className="btn btn-primary" onClick={bukaTambahKelas}>
                      <Plus size={15} /> Tambah Kelas
                    </button>
                  ) : undefined
                }
              />
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Kelas</th>
                      <th>Wali Kelas</th>
                      <th className="num">Santri Terdaftar</th>
                      <th className="num">Pemetaan Guru</th>
                      <th style={{ width: 130 }}>Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {kelasTahun.map((k) => {
                      const wali = workspace.profiles.find((p) => p.id === k.wali_kelas_id);
                      const jumlahPemetaan = workspace.teaching_assignments.filter((t) => t.class_id === k.id).length;
                      return (
                        <tr key={k.id}>
                          <td>
                            <strong style={{ fontFamily: 'var(--serif)', fontSize: 18, color: 'var(--forest-950)' }}>{k.nama}</strong>
                            <span className="sub">Tahun ajaran {tahun?.nama}</span>
                          </td>
                          <td>
                            {wali ? (
                              <span className="flex" style={{ gap: 6 }}>
                                <UserCheck size={14} color="var(--forest-700)" /> {wali.nama}
                              </span>
                            ) : (
                              <Badge tone="amber">Belum ditunjuk</Badge>
                            )}
                          </td>
                          <td className="num">{jumlahSantriKelas(k.id)}</td>
                          <td className="num">{jumlahPemetaan}</td>
                          <td>
                            <div className="table-actions">
                              <button type="button" className="btn btn-secondary btn-sm" onClick={() => bukaEditKelas(k)} disabled={!bisaUbahKelas}>
                                <Pencil size={13} /> Edit
                              </button>
                              <button
                                type="button"
                                className="btn btn-danger btn-icon btn-sm"
                                title="Hapus kelas"
                                aria-label={`Hapus kelas ${k.nama}`}
                                disabled={!bisaUbahKelas}
                                onClick={() => { setHapusTarget({ jenis: 'kelas', id: k.id, nama: k.nama }); setHapusError(null); }}
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            <p className="hint mt-3">
              Edit kelas untuk memetakan atau mengganti wali kelas. Wali kelas harus akun aktif dengan role Wali Kelas dan belum
              memegang kelas lain di tahun ajaran yang sama. Hapus kelas hanya bisa dilakukan jika belum ada santri terdaftar.
            </p>
          </div>
        </>
      )}

      {tab === 'mapel' && (
        <div className="card card-pad">
          {workspace.subjects.length === 0 ? (
            <EmptyState
              icon={<BookOpen size={22} />}
              title="Belum ada mata pelajaran"
              text="Tambahkan mata pelajaran yang diajarkan di pondok, misalnya Matematika, Bahasa Arab, Fikih, atau Tahfizh."
              action={
                <button type="button" className="btn btn-primary" onClick={bukaTambahMapel}>
                  <Plus size={15} /> Tambah Mapel
                </button>
              }
            />
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th style={{ width: 120 }}>Kode</th>
                    <th>Nama Mata Pelajaran</th>
                    <th className="num">Dipakai di Pemetaan</th>
                    <th style={{ width: 130 }}>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {[...workspace.subjects]
                    .sort((a, b) => a.nama.localeCompare(b.nama, 'id'))
                    .map((s) => {
                      const dipakai = workspace.teaching_assignments.filter((t) => t.subject_id === s.id).length;
                      return (
                        <tr key={s.id}>
                          <td>
                            <Badge tone="gold">{s.kode}</Badge>
                          </td>
                          <td className="strong">{s.nama}</td>
                          <td className="num">{dipakai}</td>
                          <td>
                            <div className="table-actions">
                              <button type="button" className="btn btn-secondary btn-sm" onClick={() => bukaEditMapel(s)}>
                                <Pencil size={13} /> Edit
                              </button>
                              <button
                                type="button"
                                className="btn btn-danger btn-icon btn-sm"
                                title="Hapus mapel"
                                aria-label={`Hapus mapel ${s.nama}`}
                                onClick={() => { setHapusTarget({ jenis: 'mapel', id: s.id, nama: s.nama }); setHapusError(null); }}
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          )}
          <p className="hint mt-3">
            Kode mapel harus unik dan otomatis ditulis kapital. Mapel yang sudah dipakai pada pemetaan atau nilai tidak dapat
            dihapus; hapus pemetaan terlebih dahulu bila belum ada nilai.
          </p>
        </div>
      )}

      {/* Modal kelas */}
      <Modal
        open={kelasFormOpen && formKelas !== null}
        onClose={() => { if (!menyimpanKelas) setKelasFormOpen(false); }}
        title={formKelas?.id ? 'Edit Kelas' : 'Tambah Kelas'}
        subtitle={`Tahun ajaran ${tahun?.nama ?? ''}`}
        size="narrow"
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setKelasFormOpen(false)} disabled={menyimpanKelas}>
              Batal
            </button>
            <button type="button" className="btn btn-primary" onClick={() => void simpanKelas()} disabled={menyimpanKelas}>
              {menyimpanKelas ? <span className="loader" /> : null}
              {menyimpanKelas ? 'Menyimpan…' : 'Simpan Kelas'}
            </button>
          </>
        }
      >
        {formKelas && (
          <>
            <div className="field">
              <label htmlFor="kelas-nama">Nama kelas <span className="req">*</span></label>
              <input id="kelas-nama" className="input" placeholder="Contoh: 7A, 8B, atau Kelas Tahfizh" value={formKelas.nama} onChange={(e) => setFormKelas({ ...formKelas, nama: e.target.value })} disabled={menyimpanKelas} />
              <span className="hint">Nama kelas harus unik dalam satu tahun ajaran.</span>
            </div>
            <div className="field">
              <label htmlFor="kelas-wali">Wali kelas <span className="muted">(opsional)</span></label>
              <select id="kelas-wali" className="select" value={formKelas.wali_kelas_id} onChange={(e) => setFormKelas({ ...formKelas, wali_kelas_id: e.target.value })} disabled={menyimpanKelas}>
                <option value="">— Belum ditunjuk —</option>
                {waliOptions.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nama} ({p.username})
                  </option>
                ))}
              </select>
              <span className="hint">
                {waliAktif.length === 0
                  ? 'Belum ada akun wali kelas aktif. Buat akun dengan role Wali Kelas di menu Akun Pengguna.'
                  : 'Hanya wali kelas aktif yang belum memegang kelas lain di tahun ajaran ini yang ditampilkan.'}
              </span>
            </div>
            {kelasError && <div className="form-error">{kelasError}</div>}
          </>
        )}
      </Modal>

      {/* Modal mapel */}
      <Modal
        open={mapelFormOpen && formMapel !== null}
        onClose={() => { if (!menyimpanMapel) setMapelFormOpen(false); }}
        title={formMapel?.id ? 'Edit Mata Pelajaran' : 'Tambah Mata Pelajaran'}
        size="narrow"
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setMapelFormOpen(false)} disabled={menyimpanMapel}>
              Batal
            </button>
            <button type="button" className="btn btn-primary" onClick={() => void simpanMapel()} disabled={menyimpanMapel}>
              {menyimpanMapel ? <span className="loader" /> : null}
              {menyimpanMapel ? 'Menyimpan…' : 'Simpan Mapel'}
            </button>
          </>
        }
      >
        {formMapel && (
          <>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="mapel-kode">Kode <span className="req">*</span></label>
                <input id="mapel-kode" className="input" placeholder="Contoh: MTK" value={formMapel.kode} onChange={(e) => setFormMapel({ ...formMapel, kode: e.target.value.toUpperCase() })} disabled={menyimpanMapel} maxLength={12} />
              </div>
              <div className="field">
                <label htmlFor="mapel-nama">Nama mapel <span className="req">*</span></label>
                <input id="mapel-nama" className="input" placeholder="Contoh: Matematika" value={formMapel.nama} onChange={(e) => setFormMapel({ ...formMapel, nama: e.target.value })} disabled={menyimpanMapel} />
              </div>
            </div>
            <div className="note-box">
              <ShieldCheck size={13} style={{ verticalAlign: -2, marginRight: 4 }} />
              Perubahan nama mapel akan tampil di semua kelas, nilai, dan rekap yang memakai mapel ini.
            </div>
            {mapelError && <div className="form-error">{mapelError}</div>}
          </>
        )}
      </Modal>

      {/* Hapus */}
      <Modal
        open={hapusTarget !== null}
        onClose={() => { if (!menghapus) setHapusTarget(null); }}
        title={hapusTarget?.jenis === 'kelas' ? 'Hapus kelas?' : 'Hapus mata pelajaran?'}
        subtitle={hapusTarget?.nama}
        size="narrow"
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setHapusTarget(null)} disabled={menghapus}>
              Batal
            </button>
            <button type="button" className="btn btn-danger-solid" onClick={() => void jalankanHapus()} disabled={menghapus}>
              {menghapus ? <span className="loader" /> : <Trash2 size={15} />}
              {menghapus ? 'Menghapus…' : 'Hapus'}
            </button>
          </>
        }
      >
        <div className="alert alert-danger">
          <Info size={17} />
          <div>
            {hapusTarget?.jenis === 'kelas'
              ? 'Kelas hanya dapat dihapus jika belum ada santri terdaftar. Pemetaan guru pada kelas ini juga akan dihapus. Tindakan ini tidak dapat dibatalkan.'
              : 'Mapel hanya dapat dihapus jika belum dipakai pada pemetaan, pengajuan nilai, atau nilai. Tindakan ini tidak dapat dibatalkan.'}
          </div>
        </div>
        {hapusError && <div className="form-error">{hapusError}</div>}
      </Modal>
    </>
  );
}
