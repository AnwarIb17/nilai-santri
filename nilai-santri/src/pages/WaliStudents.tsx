import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Clock3,
  FilePenLine,
  History,
  Info,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  UserRoundPlus,
  UsersRound,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { api } from '../lib/api';
import { rapikanPesanError } from '../lib/backend';
import { formatTanggalWaktu, STATUS_LABEL } from '../lib/format';
import type { Santri, SantriStatus } from '../types';
import { Avatar, Badge, EmptyState, InfoRow, Modal, PageHead, StatusBadge } from '../components/ui';

type ModeAjuan = 'tambah' | 'edit' | 'hapus';
interface ModalAjuan {
  mode: ModeAjuan;
  santri: Santri | null;
}

const SUMBER_LABEL: Record<string, string> = {
  langsung: 'Diubah admin',
  request: 'Permintaan wali kelas',
  import: 'Impor data',
  sistem: 'Data awal',
};

export default function WaliStudents() {
  const { workspace, profile, refresh, notify, refreshing } = useApp();
  const [searchParams] = useSearchParams();
  const tahunAktif = workspace.academic_years.find((y) => y.status === 'aktif');
  const kelasWali = tahunAktif
    ? workspace.classes.find((c) => c.academic_year_id === tahunAktif.id && c.wali_kelas_id === profile?.id)
    : undefined;

  const [tab, setTab] = useState<'data' | 'permintaan'>('data');
  const [cari, setCari] = useState('');
  const [modal, setModal] = useState<ModalAjuan | null>(() => (searchParams.get('aksi') === 'tambah' ? { mode: 'tambah', santri: null } : null));
  const [nis, setNis] = useState('');
  const [nama, setNama] = useState('');
  const [status, setStatus] = useState<SantriStatus>('aktif');
  const [catatanStatus, setCatatanStatus] = useState('');
  const [alasan, setAlasan] = useState('');
  const [modalError, setModalError] = useState<string | null>(null);
  const [menyimpan, setMenyimpan] = useState(false);
  const [riwayatTarget, setRiwayatTarget] = useState<Santri | null>(null);

  const santriKelas = useMemo(() => {
    if (!tahunAktif || !kelasWali) return [];
    const ids = new Set(
      workspace.santri_enrollments
        .filter((e) => e.academic_year_id === tahunAktif.id && e.class_id === kelasWali.id)
        .map((e) => e.santri_id),
    );
    return workspace.santri
      .filter((s) => ids.has(s.id) && !s.deleted_at)
      .sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
  }, [workspace.santri, workspace.santri_enrollments, tahunAktif, kelasWali]);

  const permintaanSaya = useMemo(
    () =>
      workspace.santri_requests
        .filter((r) => r.diajukan_oleh === profile?.id)
        .sort((a, b) => b.submitted_at.localeCompare(a.submitted_at)),
    [workspace.santri_requests, profile],
  );
  const menunggu = permintaanSaya.filter((r) => r.status === 'menunggu').length;

  const tersaring = santriKelas.filter((s) => {
    const q = cari.trim().toLowerCase();
    return !q || s.nama.toLowerCase().includes(q) || s.nis.toLowerCase().includes(q);
  });

  const pendingUntuk = (santriId: string) =>
    workspace.santri_requests.some((r) => r.santri_id === santriId && r.status === 'menunggu');

  const resetForm = () => {
    setNis('');
    setNama('');
    setStatus('aktif');
    setCatatanStatus('');
    setAlasan('');
    setModalError(null);
  };

  const bukaTambah = () => {
    resetForm();
    setModal({ mode: 'tambah', santri: null });
  };
  const bukaEdit = (s: Santri) => {
    resetForm();
    setNis(s.nis);
    setNama(s.nama);
    setStatus(s.status);
    setModal({ mode: 'edit', santri: s });
  };
  const bukaHapus = (s: Santri) => {
    resetForm();
    setModal({ mode: 'hapus', santri: s });
  };

  const kirimAjuan = async () => {
    if (!modal || !tahunAktif || !kelasWali) return;
    setModalError(null);
    const alasanBersih = alasan.trim();
    const catatanBersih = catatanStatus.trim();
    if (modal.mode === 'tambah') {
      if (!nis.trim()) return setModalError('NIS wajib diisi.');
      if (!nama.trim()) return setModalError('Nama santri wajib diisi.');
    }
    if (modal.mode === 'edit') {
      const s = modal.santri!;
      if (!nis.trim()) return setModalError('NIS wajib diisi.');
      if (!nama.trim()) return setModalError('Nama santri wajib diisi.');
      if (alasanBersih.length < 3) return setModalError('Alasan perubahan wajib diisi (minimal 3 karakter).');
      if (status !== s.status && !catatanBersih) return setModalError('Catatan wajib diisi saat mengubah status santri.');
      if (nis.trim().toUpperCase() === s.nis && nama.trim() === s.nama && status === s.status) {
        return setModalError('Tidak ada perubahan data yang diajukan.');
      }
    }
    if (modal.mode === 'hapus' && alasanBersih.length < 3) {
      return setModalError('Alasan penghapusan wajib diisi (minimal 3 karakter).');
    }

    setMenyimpan(true);
    try {
      await api.waliSubmitSantriRequest({
        academic_year_id: tahunAktif.id,
        request_type: modal.mode,
        santri_id: modal.santri?.id ?? null,
        payload:
          modal.mode === 'tambah'
            ? { nis: nis.trim().toUpperCase(), nama: nama.trim(), status: 'aktif' }
            : modal.mode === 'edit'
              ? {
                  nis: nis.trim().toUpperCase(),
                  nama: nama.trim(),
                  status,
                  catatan_status: status !== modal.santri!.status ? catatanBersih : undefined,
                }
              : {},
        alasan: alasanBersih || null,
      });
      await refresh();
      notify('success', 'Permintaan terkirim ke admin dan menunggu persetujuan. Perubahan belum berlaku sampai disetujui.');
      setModal(null);
      setTab('permintaan');
    } catch (e) {
      setModalError(rapikanPesanError(e));
    } finally {
      setMenyimpan(false);
    }
  };

  if (!tahunAktif || !kelasWali) {
    return (
      <>
        <PageHead eyebrow="Ruang wali kelas" title="Santri & Pengajuan" />
        <div className="card card-pad">
          <EmptyState
            icon={<UsersRound size={22} />}
            title={!tahunAktif ? 'Belum ada tahun ajaran aktif' : 'Anda belum dipetakan ke kelas'}
            text={
              !tahunAktif
                ? 'Admin sedang menyiapkan tahun ajaran baru. Pengajuan santri hanya tersedia saat ada tahun ajaran aktif.'
                : 'Admin belum menunjuk Anda sebagai wali kelas di tahun ajaran aktif. Setelah dipetakan, data santri kelas Anda dan pengajuan akan tampil di sini.'
            }
          />
        </div>
      </>
    );
  }

  const riwayatSantri = riwayatTarget
    ? workspace.santri_status_history
        .filter((h) => h.santri_id === riwayatTarget.id)
        .sort((a, b) => b.diubah_pada.localeCompare(a.diubah_pada))
    : [];

  const judulModal =
    modal?.mode === 'tambah' ? 'Ajukan Tambah Santri' : modal?.mode === 'edit' ? 'Ajukan Edit Data Santri' : 'Ajukan Hapus Santri';
  const namaSasaran = modal?.santri?.nama ?? '';
  const statusBerubah = modal?.mode === 'edit' && modal.santri ? status !== modal.santri.status : false;

  return (
    <>
      <PageHead
        eyebrow={`Wali kelas ${kelasWali.nama} · T.A. ${tahunAktif.nama}`}
        title="Santri & Pengajuan"
        subtitle="Ajukan perubahan data santri."
        actions={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => void refresh().catch(() => undefined)} disabled={refreshing}>
              <RefreshCw size={15} style={{ animation: refreshing ? 'spin 0.9s linear infinite' : undefined }} /> Muat Ulang
            </button>
            <button type="button" className="btn btn-primary" onClick={bukaTambah}>
              <Plus size={16} /> Ajukan Tambah Santri
            </button>
          </>
        }
      />

      <div className="alert alert-info mb-3">
        <ShieldCheck size={17} />
        <div>
          <strong>Perubahan data santri lewat persetujuan admin.</strong> Anda dapat mengajukan tambah, edit, atau hapus. Data di
          kelas baru berubah setelah admin menyetujui permintaan Anda.
        </div>
      </div>

      <div className="flex-between mb-3" style={{ gap: 10 }}>
        <div className="segmented">
          <button type="button" className={tab === 'data' ? 'active' : ''} onClick={() => setTab('data')}>
            Data Santri Kelas <span className="count">{santriKelas.length}</span>
          </button>
          <button type="button" className={tab === 'permintaan' ? 'active' : ''} onClick={() => setTab('permintaan')}>
            Permintaan Saya <span className="count">{menunggu}</span>
          </button>
        </div>
      </div>

      {tab === 'data' && (
        <div className="card card-pad">
          <div className="filter-bar">
            <div className="search-wrap">
              <Search size={16} />
              <input className="input" placeholder="Cari nama atau NIS…" value={cari} onChange={(e) => setCari(e.target.value)} aria-label="Cari santri" />
            </div>
            <Badge tone="green">{santriKelas.filter((s) => s.status === 'aktif').length} aktif</Badge>
            <Badge tone="blue">{santriKelas.filter((s) => s.status === 'lulus').length} lulus/alumni</Badge>
            <Badge tone="gray">{santriKelas.filter((s) => s.status === 'keluar' || s.status === 'pindah').length} keluar/pindah</Badge>
          </div>
          {tersaring.length === 0 ? (
            <EmptyState
              icon={<UsersRound size={22} />}
              title={santriKelas.length === 0 ? `Belum ada santri di kelas ${kelasWali.nama}` : 'Santri tidak ditemukan'}
              text={
                santriKelas.length === 0
                  ? 'Ajukan penambahan santri pertama untuk kelas ini. Setelah admin menyetujui, santri akan tampil di sini.'
                  : 'Coba gunakan kata kunci lain.'
              }
              action={
                santriKelas.length === 0 ? (
                  <button type="button" className="btn btn-primary" onClick={bukaTambah}>
                    <UserRoundPlus size={15} /> Ajukan Tambah Santri
                  </button>
                ) : undefined
              }
            />
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Santri</th>
                    <th>Status</th>
                    <th style={{ width: 265 }}>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {tersaring.map((s) => {
                    const pending = pendingUntuk(s.id);
                    return (
                      <tr key={s.id}>
                        <td>
                          <div className="cell-person">
                            <Avatar nama={s.nama} gold={s.status === 'lulus'} />
                            <div>
                              <span className="strong">{s.nama}</span>
                              <span className="sub">NIS {s.nis}</span>
                            </div>
                          </div>
                        </td>
                        <td>
                          <StatusBadge status={s.status} />
                          {pending && (
                            <span style={{ marginLeft: 6 }}>
                              <Badge tone="amber">
                                <Clock3 size={11} /> Menunggu
                              </Badge>
                            </span>
                          )}
                        </td>
                        <td>
                          <div className="table-actions">
                            <button type="button" className="btn btn-ghost btn-icon btn-sm" title="Riwayat status" aria-label={`Riwayat status ${s.nama}`} onClick={() => setRiwayatTarget(s)}>
                              <History size={15} />
                            </button>
                            <button type="button" className="btn btn-secondary btn-sm" onClick={() => bukaEdit(s)} disabled={pending} title={pending ? 'Masih ada permintaan menunggu untuk santri ini' : undefined}>
                              <Pencil size={13} /> Ajukan Edit
                            </button>
                            <button type="button" className="btn btn-danger btn-sm" onClick={() => bukaHapus(s)} disabled={pending} title={pending ? 'Masih ada permintaan menunggu untuk santri ini' : undefined}>
                              <Trash2 size={13} /> Hapus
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
            Santri yang sudah memiliki permintaan menunggu belum dapat diajukan perubahan lain sampai admin memutuskan. Santri
            berstatus lulus, keluar, atau pindah tetap tampil di sini, tetapi tidak ikut ranking dan rekap aktif.
          </p>
        </div>
      )}

      {tab === 'permintaan' && (
        <div className="stack-sm">
          {permintaanSaya.length === 0 ? (
            <div className="card card-pad">
              <EmptyState
                icon={<FilePenLine size={22} />}
                title="Belum ada permintaan"
                text="Ajukan tambah, edit, atau hapus santri dari tab Data Santri Kelas. Semua permintaan dan keputusan admin akan tampil di sini."
                action={
                  <button type="button" className="btn btn-primary" onClick={bukaTambah}>
                    <Plus size={15} /> Ajukan Tambah Santri
                  </button>
                }
              />
            </div>
          ) : (
            permintaanSaya.map((r) => {
              const kelas = workspace.classes.find((c) => c.id === r.class_id)?.nama ?? '—';
              const lama = r.data_lama ?? {};
              const namaTampil = r.request_type === 'tambah' ? r.payload.nama ?? 'Santri baru' : String(lama.nama ?? 'Santri');
              const jenisLabel = r.request_type === 'tambah' ? 'Tambah santri' : r.request_type === 'edit' ? 'Edit santri' : 'Hapus santri';
              const tone = r.request_type === 'tambah' ? 'green' : r.request_type === 'edit' ? 'blue' : 'red';
              return (
                <div key={r.id} className="approval-card">
                  <div className="approval-head">
                    <div style={{ flex: 1, minWidth: 220 }}>
                      <div className="flex flex-wrap" style={{ gap: 7 }}>
                        <span className="approval-title">{jenisLabel} · {namaTampil}</span>
                        <StatusBadge status={r.status} />
                        <Badge tone={tone}>{jenisLabel}</Badge>
                      </div>
                      <div className="approval-meta">
                        <span>Kelas {kelas}</span>
                        <span>Diajukan: {formatTanggalWaktu(r.submitted_at)}</span>
                        {r.reviewed_at && <span>Diputuskan: {formatTanggalWaktu(r.reviewed_at)}</span>}
                      </div>
                    </div>
                  </div>
                  <div className="approval-body">
                    {r.alasan && (
                      <div className="note-box mb-2" style={{ marginTop: 0 }}>
                        <strong>{r.request_type === 'tambah' ? 'Keterangan' : 'Alasan'}:</strong> {r.alasan}
                      </div>
                    )}
                    {r.status === 'menunggu' && (
                      <div className="note-box" style={{ marginTop: 0 }}>
                        <Clock3 size={13} style={{ verticalAlign: -2, marginRight: 4 }} />
                        Menunggu persetujuan admin. Perubahan belum berlaku.
                      </div>
                    )}
                    {r.status === 'disetujui' && (
                      <div className="note-box green" style={{ marginTop: 0 }}>
                        Disetujui admin. Perubahan sudah diterapkan pada data santri.
                      </div>
                    )}
                    {r.status === 'ditolak' && (
                      <div className="note-box red" style={{ marginTop: 0 }}>
                        <strong>Ditolak admin:</strong> {r.alasan_penolakan ?? 'Tidak ada alasan tertulis.'}
                      </div>
                    )}
                    {r.request_type === 'edit' && (
                      <div className="table-wrap mt-2">
                        <table className="table">
                          <thead>
                            <tr>
                              <th>Data</th>
                              <th>Sebelum</th>
                              <th>Diajukan</th>
                            </tr>
                          </thead>
                          <tbody>
                            <tr>
                              <td className="strong">NIS</td>
                              <td>{String(lama.nis ?? '—')}</td>
                              <td className="strong">{r.payload.nis ?? '—'}</td>
                            </tr>
                            <tr>
                              <td className="strong">Nama</td>
                              <td>{String(lama.nama ?? '—')}</td>
                              <td className="strong">{r.payload.nama ?? '—'}</td>
                            </tr>
                            <tr>
                              <td className="strong">Status</td>
                              <td>{STATUS_LABEL[(lama.status as SantriStatus) ?? 'aktif'] ?? String(lama.status ?? '—')}</td>
                              <td>
                                <StatusBadge status={String(r.payload.status ?? 'aktif')} />
                              </td>
                            </tr>
                          </tbody>
                        </table>
                      </div>
                    )}
                    {r.request_type === 'edit' && r.payload.catatan_status && (
                      <p className="hint mt-2">Catatan perubahan status: {r.payload.catatan_status}</p>
                    )}
                    {r.request_type === 'hapus' && (
                      <p className="hint mt-2">
                        Data yang diajukan untuk dihapus: {String(lama.nama ?? '—')} · NIS {String(lama.nis ?? '—')} ·{' '}
                        {STATUS_LABEL[(lama.status as SantriStatus) ?? 'aktif'] ?? '—'}.
                      </p>
                    )}
                    {r.request_type === 'tambah' && (
                      <p className="hint mt-2">
                        NIS {r.payload.nis ?? '—'} · Kelas {kelas} · Status aktif.
                      </p>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Modal ajuan */}
      <Modal
        open={modal !== null}
        onClose={() => { if (!menyimpan) setModal(null); }}
        title={judulModal}
        subtitle={
          modal?.mode === 'tambah'
            ? `Santri baru akan ditempatkan di kelas ${kelasWali.nama}.`
            : modal?.mode === 'edit'
              ? `${namaSasaran} · Kelas ${kelasWali.nama}`
              : modal
                ? `${namaSasaran} · NIS ${modal.santri?.nis ?? ''}`
                : undefined
        }
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setModal(null)} disabled={menyimpan}>
              Batal
            </button>
            <button type="button" className={modal?.mode === 'hapus' ? 'btn btn-danger-solid' : 'btn btn-primary'} onClick={() => void kirimAjuan()} disabled={menyimpan}>
              {menyimpan ? <span className="loader" /> : modal?.mode === 'hapus' ? <Trash2 size={15} /> : <FilePenLine size={15} />}
              {menyimpan ? 'Mengirim…' : 'Kirim ke Admin'}
            </button>
          </>
        }
      >
        {modal && (
          <>
            {modal.mode === 'tambah' && (
              <>
                <div className="form-grid">
                  <div className="field">
                    <label htmlFor="w-nis">NIS <span className="req">*</span></label>
                    <input id="w-nis" className="input" placeholder="Contoh: 2026008" value={nis} onChange={(e) => setNis(e.target.value)} disabled={menyimpan} />
                  </div>
                  <div className="field">
                    <label htmlFor="w-nama">Nama lengkap <span className="req">*</span></label>
                    <input id="w-nama" className="input" placeholder="Nama santri" value={nama} onChange={(e) => setNama(e.target.value)} disabled={menyimpan} />
                  </div>
                  <div className="field">
                    <label>Kelas</label>
                    <input className="input" value={`Kelas ${kelasWali.nama}`} disabled />
                  </div>
                  <div className="field">
                    <label>Status</label>
                    <input className="input" value="Aktif" disabled />
                  </div>
                </div>
                <div className="field">
                  <label htmlFor="w-alasan-tambah">Keterangan <span className="muted">(opsional)</span></label>
                  <textarea id="w-alasan-tambah" className="textarea" style={{ minHeight: 76 }} placeholder="Contoh: Santri pindahan dari pondok lain, sudah mengikuti kegiatan sejak awal semester." value={alasan} onChange={(e) => setAlasan(e.target.value)} disabled={menyimpan} />
                </div>
              </>
            )}
            {modal.mode === 'edit' && modal.santri && (
              <>
                <div className="form-grid">
                  <div className="field">
                    <label htmlFor="w-nis">NIS <span className="req">*</span></label>
                    <input id="w-nis" className="input" value={nis} onChange={(e) => setNis(e.target.value)} disabled={menyimpan} />
                  </div>
                  <div className="field">
                    <label htmlFor="w-nama">Nama lengkap <span className="req">*</span></label>
                    <input id="w-nama" className="input" value={nama} onChange={(e) => setNama(e.target.value)} disabled={menyimpan} />
                  </div>
                  <div className="field">
                    <label htmlFor="w-status">Status <span className="req">*</span></label>
                    <select id="w-status" className="select" value={status} onChange={(e) => setStatus(e.target.value as SantriStatus)} disabled={menyimpan}>
                      {Object.entries(STATUS_LABEL).map(([val, label]) => (
                        <option key={val} value={val}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label>Kelas</label>
                    <input className="input" value={`Kelas ${kelasWali.nama}`} disabled />
                  </div>
                </div>
                {statusBerubah && (
                  <div className="field">
                    <label htmlFor="w-catatan">Catatan perubahan status <span className="req">*</span></label>
                    <textarea id="w-catatan" className="textarea" style={{ minHeight: 72 }} placeholder="Contoh: Santri menyelesaikan hafalan dan diwisuda tahun ini." value={catatanStatus} onChange={(e) => setCatatanStatus(e.target.value)} disabled={menyimpan} />
                    <span className="hint">
                      Status berubah dari <strong>{STATUS_LABEL[modal.santri.status]}</strong> menjadi <strong>{STATUS_LABEL[status]}</strong>. Catatan akan tersimpan di riwayat status setelah disetujui admin.
                    </span>
                  </div>
                )}
                <div className="field">
                  <label htmlFor="w-alasan-edit">Alasan perubahan <span className="req">*</span></label>
                  <textarea id="w-alasan-edit" className="textarea" style={{ minHeight: 76 }} placeholder="Jelaskan alasan perubahan data agar admin dapat memeriksa." value={alasan} onChange={(e) => setAlasan(e.target.value)} disabled={menyimpan} />
                </div>
              </>
            )}
            {modal.mode === 'hapus' && modal.santri && (
              <>
                <div className="alert alert-danger">
                  <Info size={17} />
                  <div>
                    Permintaan ini akan menghapus <strong>{modal.santri.nama}</strong> (NIS {modal.santri.nis}) dari data kelas
                    setelah disetujui admin. Riwayat dan nilai yang sudah ada tetap tersimpan untuk audit, tetapi santri tidak lagi
                    masuk ranking dan rekap aktif. Bila santri hanya keluar atau pindah, pertimbangkan mengajukan perubahan status.
                  </div>
                </div>
                <div className="field">
                  <label htmlFor="w-alasan-hapus">Alasan penghapusan <span className="req">*</span></label>
                  <textarea id="w-alasan-hapus" className="textarea" placeholder="Contoh: Santri tercatat ganda karena kesalahan input data awal." value={alasan} onChange={(e) => setAlasan(e.target.value)} disabled={menyimpan} />
                </div>
              </>
            )}
            <div className="note-box">
              <ShieldCheck size={13} style={{ verticalAlign: -2, marginRight: 4 }} />
              Permintaan akan dikirim ke admin. Data belum berubah sampai admin menyetujui.
            </div>
            {modalError && <div className="form-error">{modalError}</div>}
          </>
        )}
      </Modal>

      {/* Riwayat status */}
      <Modal
        open={riwayatTarget !== null}
        onClose={() => setRiwayatTarget(null)}
        title="Riwayat Status Santri"
        subtitle={riwayatTarget ? `${riwayatTarget.nama} · NIS ${riwayatTarget.nis}` : undefined}
        footer={<button type="button" className="btn btn-primary" onClick={() => setRiwayatTarget(null)}>Tutup</button>}
      >
        {riwayatTarget && (
          <>
            <dl className="kv">
              <InfoRow label="Status saat ini">
                <StatusBadge status={riwayatTarget.status} />
              </InfoRow>
              <InfoRow label="Kelas">Kelas {kelasWali.nama}</InfoRow>
            </dl>
            {riwayatSantri.length === 0 ? (
              <EmptyState icon={<History size={22} />} title="Belum ada riwayat status" text="Perubahan status santri akan tercatat otomatis di sini." />
            ) : (
              <div className="timeline">
                {riwayatSantri.map((h) => (
                  <div key={h.id} className="timeline-item">
                    <span className={`timeline-dot ${h.status_baru === 'aktif' ? '' : h.status_baru === 'lulus' ? 'blue' : 'amber'}`} />
                    <div className="timeline-content">
                      <div className="timeline-title">
                        {h.status_lama ? `${STATUS_LABEL[h.status_lama]} → ${STATUS_LABEL[h.status_baru]}` : `Terdaftar sebagai ${STATUS_LABEL[h.status_baru]}`}
                      </div>
                      <div className="timeline-meta">
                        {formatTanggalWaktu(h.diubah_pada)} · {workspace.profiles.find((p) => p.id === h.diubah_oleh)?.nama ?? 'Sistem'} · {SUMBER_LABEL[h.sumber] ?? h.sumber}
                      </div>
                      {h.catatan && <div className="note-box mt-2" style={{ fontSize: 12 }}>{h.catatan}</div>}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </Modal>

    </>
  );
}
