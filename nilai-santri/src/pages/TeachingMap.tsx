import { useMemo, useState } from 'react';
import { BookOpenCheck, GraduationCap, Info, Link2, Network, Plus, Trash2, UserRound } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { api } from '../lib/api';
import { rapikanPesanError } from '../lib/backend';
import type { TeachingAssignment } from '../types';
import { Badge, EmptyState, Modal, PageHead } from '../components/ui';

export default function TeachingMap() {
  const { workspace, refresh, notify } = useApp();
  const tahunAktif = workspace.academic_years.find((y) => y.status === 'aktif');

  const kelasAktif = useMemo(
    () =>
      tahunAktif
        ? workspace.classes
            .filter((c) => c.academic_year_id === tahunAktif.id)
            .sort((a, b) => a.nama.localeCompare(b.nama, 'id', { numeric: true }))
        : [],
    [workspace.classes, tahunAktif],
  );
  const mapelUrut = useMemo(() => [...workspace.subjects].sort((a, b) => a.nama.localeCompare(b.nama, 'id')), [workspace.subjects]);
  const guruAktif = useMemo(
    () => workspace.profiles.filter((p) => p.role === 'guru' && p.aktif).sort((a, b) => a.nama.localeCompare(b.nama, 'id')),
    [workspace.profiles],
  );

  const [kelasId, setKelasId] = useState(() => kelasAktif[0]?.id ?? '');
  const [mapelId, setMapelId] = useState(() => mapelUrut[0]?.id ?? '');
  const [guruId, setGuruId] = useState(() => guruAktif[0]?.id ?? '');
  const [error, setError] = useState<string | null>(null);
  const [menyimpan, setMenyimpan] = useState(false);
  const [hapusTarget, setHapusTarget] = useState<TeachingAssignment | null>(null);
  const [hapusError, setHapusError] = useState<string | null>(null);
  const [menghapus, setMenghapus] = useState(false);

  const kelasEfektif = kelasAktif.find((k) => k.id === kelasId) ?? kelasAktif[0];
  const mapelEfektif = mapelUrut.find((m) => m.id === mapelId) ?? mapelUrut[0];
  const guruEfektif = guruAktif.find((g) => g.id === guruId) ?? guruAktif[0];

  const daftar = useMemo(() => {
    if (!tahunAktif) return [];
    const kelasIds = new Set(kelasAktif.map((k) => k.id));
    return workspace.teaching_assignments
      .filter((t) => kelasIds.has(t.class_id))
      .sort((a, b) => {
        const ka = workspace.classes.find((c) => c.id === a.class_id)?.nama ?? '';
        const kb = workspace.classes.find((c) => c.id === b.class_id)?.nama ?? '';
        const ma = workspace.subjects.find((s) => s.id === a.subject_id)?.nama ?? '';
        const mb = workspace.subjects.find((s) => s.id === b.subject_id)?.nama ?? '';
        return ka.localeCompare(kb, 'id', { numeric: true }) || ma.localeCompare(mb, 'id');
      });
  }, [workspace.teaching_assignments, workspace.classes, workspace.subjects, kelasAktif, tahunAktif]);

  const namaKelas = (id: string) => workspace.classes.find((c) => c.id === id)?.nama ?? '—';
  const namaMapel = (id: string) => workspace.subjects.find((s) => s.id === id)?.nama ?? '—';
  const namaGuru = (id: string) => workspace.profiles.find((p) => p.id === id)?.nama ?? '—';

  const tambah = async () => {
    setError(null);
    if (!tahunAktif) return setError('Belum ada tahun ajaran aktif.');
    if (!kelasEfektif || !mapelEfektif || !guruEfektif) return setError('Lengkapi kelas, mapel, dan guru terlebih dahulu.');
    setMenyimpan(true);
    try {
      await api.adminSaveTeachingAssignment({ class_id: kelasEfektif.id, subject_id: mapelEfektif.id, guru_id: guruEfektif.id });
      await refresh();
      notify('success', `${guruEfektif.nama} dipetakan mengajar ${mapelEfektif.nama} di kelas ${kelasEfektif.nama}.`);
    } catch (e) {
      setError(rapikanPesanError(e));
    } finally {
      setMenyimpan(false);
    }
  };

  const hapus = async () => {
    if (!hapusTarget) return;
    setHapusError(null);
    setMenghapus(true);
    try {
      await api.adminDeleteTeachingAssignment(hapusTarget.id);
      await refresh();
      notify('success', `Pemetaan ${namaGuru(hapusTarget.guru_id)} — ${namaMapel(hapusTarget.subject_id)} di kelas ${namaKelas(hapusTarget.class_id)} dihapus.`);
      setHapusTarget(null);
    } catch (e) {
      setHapusError(rapikanPesanError(e));
    } finally {
      setMenghapus(false);
    }
  };

  if (!tahunAktif) {
    return (
      <>
        <PageHead eyebrow="Akademik" title="Pemetaan Guru" />
        <div className="card card-pad">
          <EmptyState icon={<Network size={22} />} title="Belum ada tahun ajaran aktif" text="Pemetaan guru dilakukan pada tahun ajaran aktif. Buat atau aktifkan tahun ajaran terlebih dahulu di menu Tahun Ajaran." />
        </div>
      </>
    );
  }

  return (
    <>
      <PageHead
        eyebrow={`Tahun ajaran ${tahunAktif.nama}`}
        title="Pemetaan Guru"
        subtitle="Guru per kelas dan mapel."
        actions={
          <Badge tone="green">
            <Link2 size={13} /> {daftar.length} pemetaan aktif
          </Badge>
        }
      />

      {kelasAktif.length === 0 || mapelUrut.length === 0 || guruAktif.length === 0 ? (
        <div className="alert alert-warn mb-3">
          <Info size={17} />
          <div>
            Pemetaan membutuhkan minimal satu <strong>kelas</strong> di tahun ajaran aktif, satu <strong>mata pelajaran</strong>, dan
            satu <strong>akun guru aktif</strong>. Lengkapi dulu di menu Kelas &amp; Mapel atau Akun Pengguna.
          </div>
        </div>
      ) : null}

      <div className="grid-main">
        <div className="card card-pad">
          <div className="card-head">
            <div>
              <h3>Daftar pemetaan</h3>
              <p>Satu guru per kelas dan mapel.</p>
            </div>
          </div>
          {daftar.length === 0 ? (
            <EmptyState
              icon={<Network size={22} />}
              title="Belum ada pemetaan guru"
              text="Gunakan formulir di samping untuk memetakan guru ke kelas dan mata pelajaran. Setelah dipetakan, guru dapat langsung menginput nilai."
            />
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Kelas</th>
                    <th>Mata Pelajaran</th>
                    <th>Guru Pengampu</th>
                    <th style={{ width: 66 }}>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {daftar.map((t) => (
                    <tr key={t.id}>
                      <td>
                        <strong style={{ fontFamily: 'var(--serif)', fontSize: 18, color: 'var(--forest-950)' }}>{namaKelas(t.class_id)}</strong>
                      </td>
                      <td>
                        <span className="strong">{namaMapel(t.subject_id)}</span>
                        <span className="sub">{workspace.subjects.find((s) => s.id === t.subject_id)?.kode}</span>
                      </td>
                      <td>
                        <span className="flex" style={{ gap: 7 }}>
                          <span className="avatar" style={{ width: 28, height: 28, flexBasis: 28, borderRadius: 8, fontSize: 10.5 }}>
                            {namaGuru(t.guru_id).split(' ').filter((x) => !['Ust.', 'Ustadz', 'Ustzh.', 'Ustadzah', 'H.', 'KH.'].includes(x)).slice(0, 2).map((x) => x[0]).join('')}
                          </span>
                          {namaGuru(t.guru_id)}
                        </span>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-danger btn-icon btn-sm"
                          title="Hapus pemetaan"
                          aria-label={`Hapus pemetaan ${namaMapel(t.subject_id)} kelas ${namaKelas(t.class_id)}`}
                          onClick={() => { setHapusTarget(t); setHapusError(null); }}
                        >
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="stack">
          <div className="card card-pad">
            <div className="card-head">
              <div>
                <h3>Tambah pemetaan</h3>
                <p>Pilih kelas, mapel, lalu guru pengampu.</p>
              </div>
            </div>
            <div className="stack-sm">
              <div className="field">
                <label htmlFor="map-kelas">Kelas</label>
                <select id="map-kelas" className="select" value={kelasEfektif?.id ?? ''} onChange={(e) => setKelasId(e.target.value)} disabled={kelasAktif.length === 0 || menyimpan}>
                  {kelasAktif.length === 0 && <option value="">Belum ada kelas</option>}
                  {kelasAktif.map((k) => (
                    <option key={k.id} value={k.id}>
                      Kelas {k.nama}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="map-mapel">Mata pelajaran</label>
                <select id="map-mapel" className="select" value={mapelEfektif?.id ?? ''} onChange={(e) => setMapelId(e.target.value)} disabled={mapelUrut.length === 0 || menyimpan}>
                  {mapelUrut.length === 0 && <option value="">Belum ada mapel</option>}
                  {mapelUrut.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.nama} ({m.kode})
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="map-guru">Guru pengampu</label>
                <select id="map-guru" className="select" value={guruEfektif?.id ?? ''} onChange={(e) => setGuruId(e.target.value)} disabled={guruAktif.length === 0 || menyimpan}>
                  {guruAktif.length === 0 && <option value="">Belum ada akun guru aktif</option>}
                  {guruAktif.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.nama}
                    </option>
                  ))}
                </select>
                <span className="hint">Hanya akun dengan role Guru dan status aktif yang dapat dipilih.</span>
              </div>
              {error && <div className="form-error">{error}</div>}
              <button type="button" className="btn btn-primary btn-block" onClick={() => void tambah()} disabled={menyimpan || kelasAktif.length === 0 || mapelUrut.length === 0 || guruAktif.length === 0}>
                {menyimpan ? <span className="loader" /> : <Plus size={16} />}
                {menyimpan ? 'Menyimpan…' : 'Tambah Pemetaan'}
              </button>
            </div>
          </div>

          <div className="card card-pad">
            <div className="flex" style={{ alignItems: 'flex-start', gap: 10 }}>
              <span className="stat-ic gold" style={{ width: 35, height: 35, flexBasis: 35 }}>
                <GraduationCap size={16} />
              </span>
              <div>
                <strong style={{ fontSize: 13 }}>Dampak pemetaan</strong>
                <ul style={{ margin: '6px 0 0', paddingLeft: 17, display: 'grid', gap: 5, fontSize: 12.5, color: 'var(--muted)', lineHeight: 1.55 }}>
                  <li>Guru hanya melihat dan mengisi nilai untuk kelas–mapel yang dipetakan.</li>
                  <li>Pengajuan nilai dan perubahan nilai dari guru diperiksa admin.</li>
                  <li>Pemetaan yang sudah memiliki pengajuan atau nilai tidak dapat dihapus.</li>
                  <li>Pemetaan tidak disalin otomatis ke tahun ajaran baru; petakan ulang setelah tahun ajaran baru dibuat.</li>
                </ul>
              </div>
            </div>
          </div>

          <div className="card card-pad">
            <div className="flex" style={{ gap: 8, flexWrap: 'wrap' }}>
              <Badge tone="gray"><BookOpenCheck size={12} /> {kelasAktif.length} kelas</Badge>
              <Badge tone="gray"><UserRound size={12} /> {guruAktif.length} guru aktif</Badge>
              <Badge tone="gray"><BookOpenCheck size={12} /> {mapelUrut.length} mapel</Badge>
            </div>
          </div>
        </div>
      </div>

      <Modal
        open={hapusTarget !== null}
        onClose={() => { if (!menghapus) setHapusTarget(null); }}
        title="Hapus pemetaan guru?"
        subtitle={hapusTarget ? `${namaGuru(hapusTarget.guru_id)} · ${namaMapel(hapusTarget.subject_id)} · Kelas ${namaKelas(hapusTarget.class_id)}` : undefined}
        size="narrow"
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setHapusTarget(null)} disabled={menghapus}>
              Batal
            </button>
            <button type="button" className="btn btn-danger-solid" onClick={() => void hapus()} disabled={menghapus}>
              {menghapus ? <span className="loader" /> : <Trash2 size={15} />}
              {menghapus ? 'Menghapus…' : 'Hapus Pemetaan'}
            </button>
          </>
        }
      >
        <div className="alert alert-warn">
          <Info size={17} />
          <div>
            Setelah dihapus, guru tidak lagi dapat menginput nilai untuk kelas dan mapel ini. Pemetaan yang sudah memiliki
            pengajuan atau nilai akan ditolak oleh sistem.
          </div>
        </div>
        {hapusError && <div className="form-error">{hapusError}</div>}
      </Modal>
    </>
  );
}
