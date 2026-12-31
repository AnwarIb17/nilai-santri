import { useMemo, useRef, useState } from 'react';
import {
  Download,
  FileDown,
  FileSpreadsheet,
  History,
  Info,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  UsersRound,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { api } from '../lib/api';
import { rapikanPesanError } from '../lib/backend';
import {
  bacaFileSantri,
  unduhExportSantri,
  unduhTemplateSantri,
  validasiImportSantri,
  type BarisPreview,
  type HasilValidasiImport,
} from '../lib/csv';
import { formatTanggalWaktu, STATUS_LABEL } from '../lib/format';
import type { ImportResult, Santri, SantriStatus } from '../types';
import { Avatar, Badge, EmptyState, InfoRow, Modal, PageHead, StatusBadge } from '../components/ui';

interface FormSantri {
  id: string | null;
  nis: string;
  nama: string;
  class_id: string;
  status: SantriStatus;
  status_awal: SantriStatus | null;
  catatan: string;
}

const SUMBER_LABEL: Record<string, string> = {
  langsung: 'Diubah admin',
  request: 'Permintaan wali kelas',
  import: 'Impor data',
  sistem: 'Data awal',
};

export default function StudentsPage() {
  const { workspace, profile, refresh, notify } = useApp();
  const isAdmin = profile?.role === 'admin';
  const tahunOptions = useMemo(() => {
    return [...workspace.academic_years].sort((a, b) => {
      if (a.status !== b.status) return a.status === 'aktif' ? -1 : 1;
      return b.created_at.localeCompare(a.created_at);
    });
  }, [workspace.academic_years]);
  const [tahunId, setTahunId] = useState(() => tahunOptions.find((y) => y.status === 'aktif')?.id ?? tahunOptions[0]?.id ?? '');
  const tahun = tahunOptions.find((y) => y.id === tahunId) ?? tahunOptions[0];
  const tahunAktif = workspace.academic_years.find((y) => y.status === 'aktif');
  const bisaUbah = isAdmin && tahun?.status === 'aktif';

  const [cari, setCari] = useState('');
  const [filterKelas, setFilterKelas] = useState('');
  const [filterStatus, setFilterStatus] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<FormSantri | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [menyimpan, setMenyimpan] = useState(false);

  const [hapusTarget, setHapusTarget] = useState<Santri | null>(null);
  const [alasanHapus, setAlasanHapus] = useState('');
  const [hapusError, setHapusError] = useState<string | null>(null);
  const [menghapus, setMenghapus] = useState(false);

  const [riwayatTarget, setRiwayatTarget] = useState<Santri | null>(null);

  const [importOpen, setImportOpen] = useState(false);
  const [preview, setPreview] = useState<HasilValidasiImport | null>(null);
  const [namaFile, setNamaFile] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const [importResult, setImportResult] = useState<ImportResult | null>(null);
  const [membacaFile, setMembacaFile] = useState(false);
  const [mengimpor, setMengimpor] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const kelasTahun = useMemo(
    () =>
      tahun
        ? workspace.classes
            .filter((c) => c.academic_year_id === tahun.id)
            .sort((a, b) => a.nama.localeCompare(b.nama, 'id', { numeric: true }))
        : [],
    [workspace.classes, tahun],
  );

  const dataSantri = useMemo(() => {
    if (!tahun) return [];
    const kelasMap = new Map(kelasTahun.map((k) => [k.id, k]));
    const enrollmentBySantri = new Map(
      workspace.santri_enrollments.filter((e) => e.academic_year_id === tahun.id).map((e) => [e.santri_id, e]),
    );
    return workspace.santri
      .filter((s) => !s.deleted_at && enrollmentBySantri.has(s.id))
      .map((s) => ({ santri: s, kelas: kelasMap.get(enrollmentBySantri.get(s.id)!.class_id) }))
      .sort((a, b) => {
        const ka = a.kelas?.nama ?? '';
        const kb = b.kelas?.nama ?? '';
        return ka.localeCompare(kb, 'id', { numeric: true }) || a.santri.nama.localeCompare(b.santri.nama, 'id');
      });
  }, [workspace.santri, workspace.santri_enrollments, tahun, kelasTahun]);

  const tersaring = dataSantri.filter(({ santri, kelas }) => {
    const q = cari.trim().toLowerCase();
    if (q && !santri.nama.toLowerCase().includes(q) && !santri.nis.toLowerCase().includes(q)) return false;
    if (filterKelas && kelas?.id !== filterKelas) return false;
    if (filterStatus && santri.status !== filterStatus) return false;
    return true;
  });

  const hitungStatus = (status: string) => dataSantri.filter((d) => d.santri.status === status).length;

  const bukaTambah = () => {
    setForm({
      id: null,
      nis: '',
      nama: '',
      class_id: kelasTahun[0]?.id ?? '',
      status: 'aktif',
      status_awal: null,
      catatan: '',
    });
    setFormError(null);
    setFormOpen(true);
  };

  const bukaEdit = (santri: Santri, kelasId: string | undefined) => {
    if (!tahun) return;
    const enrollment = workspace.santri_enrollments.find((e) => e.santri_id === santri.id && e.academic_year_id === tahun.id);
    setForm({
      id: santri.id,
      nis: santri.nis,
      nama: santri.nama,
      class_id: enrollment?.class_id ?? kelasId ?? kelasTahun[0]?.id ?? '',
      status: santri.status,
      status_awal: santri.status,
      catatan: '',
    });
    setFormError(null);
    setFormOpen(true);
  };

  const simpanSantri = async () => {
    if (!form) return;
    setFormError(null);
    if (!form.nis.trim()) return setFormError('NIS wajib diisi.');
    if (!form.nama.trim()) return setFormError('Nama santri wajib diisi.');
    if (!form.class_id) return setFormError('Kelas wajib dipilih.');
    const statusBerubah = form.id !== null && form.status_awal !== form.status;
    if (statusBerubah && !form.catatan.trim()) {
      return setFormError('Catatan wajib diisi saat mengubah status santri agar perubahan tercatat di riwayat.');
    }
    setMenyimpan(true);
    try {
      await api.adminSaveSantri({
        id: form.id,
        nis: form.nis,
        nama: form.nama,
        class_id: form.class_id,
        status: form.status,
        catatan: form.catatan.trim() || null,
      });
      await refresh();
      notify('success', form.id ? `Data santri ${form.nama.trim()} berhasil diperbarui.` : `Santri ${form.nama.trim()} berhasil ditambahkan.`);
      setFormOpen(false);
    } catch (e) {
      setFormError(rapikanPesanError(e));
    } finally {
      setMenyimpan(false);
    }
  };

  const konfirmasiHapus = async () => {
    if (!hapusTarget) return;
    setHapusError(null);
    if (alasanHapus.trim().length < 3) {
      setHapusError('Alasan penghapusan wajib diisi (minimal 3 karakter).');
      return;
    }
    setMenghapus(true);
    try {
      await api.adminDeleteSantri(hapusTarget.id, alasanHapus.trim());
      await refresh();
      notify('success', `Data santri ${hapusTarget.nama} dihapus. Riwayat dan jejak audit tetap tersimpan.`);
      setHapusTarget(null);
      setAlasanHapus('');
    } catch (e) {
      setHapusError(rapikanPesanError(e));
    } finally {
      setMenghapus(false);
    }
  };

  const bukaImport = () => {
    setPreview(null);
    setNamaFile('');
    setImportError(null);
    setImportResult(null);
    setImportOpen(true);
  };

  const pilihFile = async (file: File | undefined) => {
    if (!file) return;
    setImportError(null);
    setImportResult(null);
    setPreview(null);
    setNamaFile(file.name);
    setMembacaFile(true);
    try {
      if (!tahunAktif) throw new Error('Impor hanya dapat dilakukan saat ada tahun ajaran aktif.');
      const rows = await bacaFileSantri(file);
      const hasil = validasiImportSantri(rows, workspace, tahunAktif.id);
      setPreview(hasil);
      if (hasil.validCount === 0) {
        setImportError('Tidak ada baris valid untuk diimpor. Periksa kembali file dan pesan pada pratinjau.');
      }
    } catch (e) {
      setImportError(rapikanPesanError(e));
    } finally {
      setMembacaFile(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const jalankanImport = async () => {
    if (!preview || !tahunAktif) return;
    const valid: BarisPreview[] = preview.rows.filter((r) => r.valid);
    if (valid.length === 0) return;
    setMengimpor(true);
    setImportError(null);
    try {
      const res = await api.adminImportSantri(
        tahunAktif.id,
        valid.map((r) => ({ baris: r.baris, nis: r.nis, nama: r.nama, kelas: r.kelas, status: r.status })),
      );
      await refresh();
      setImportResult(res);
      setPreview(null);
      notify('success', `Impor selesai: ${res.berhasil} santri ditambahkan${res.gagal.length ? `, ${res.gagal.length} gagal` : ''}.`);
    } catch (e) {
      setImportError(rapikanPesanError(e));
    } finally {
      setMengimpor(false);
    }
  };

  const ekspor = (format: 'xlsx' | 'csv') => {
    if (!tahun) return;
    const rows = dataSantri.map(({ santri, kelas }) => ({
      nis: santri.nis,
      nama: santri.nama,
      kelas: kelas?.nama ?? '',
      status: STATUS_LABEL[santri.status],
    }));
    unduhExportSantri(rows, tahun.nama, format);
    notify('success', `Data ${rows.length} santri diekspor sebagai ${format === 'xlsx' ? 'Excel' : 'CSV'}.`);
  };

  if (!tahun) {
    return (
      <>
        <PageHead eyebrow="Data induk" title="Data Santri" />
        <div className="card card-pad">
          <EmptyState icon={<UsersRound size={22} />} title="Belum ada tahun ajaran" text="Data santri akan tampil setelah admin membuat tahun ajaran dan kelas." />
        </div>
      </>
    );
  }

  const riwayatSantri = riwayatTarget
    ? workspace.santri_status_history
        .filter((h) => h.santri_id === riwayatTarget.id)
        .sort((a, b) => b.diubah_pada.localeCompare(a.diubah_pada))
    : [];

  return (
    <>
      <PageHead
        eyebrow={tahun.status === 'aktif' ? `Tahun ajaran ${tahun.nama}` : `Arsip tahun ajaran ${tahun.nama}`}
        title="Data Santri"
        subtitle={isAdmin ? 'Kelola data santri.' : 'Mode baca saja.'}
        actions={
          isAdmin && bisaUbah ? (
            <>
              <button type="button" className="btn btn-secondary" onClick={bukaImport}>
                <Upload size={16} /> Impor Data
              </button>
              <button type="button" className="btn btn-primary" onClick={bukaTambah}>
                <Plus size={16} /> Tambah Santri
              </button>
            </>
          ) : (
            <Badge tone="blue">
              <ShieldCheck size={13} /> {isAdmin ? 'Arsip · hanya baca' : 'Hanya baca'}
            </Badge>
          )
        }
      />

      {tahun.status === 'ditutup' && (
        <div className="alert alert-info mb-3">
          <Info size={17} />
          <div>
            Tahun ajaran <strong>{tahun.nama}</strong> sudah ditutup. Data hanya dapat dibaca. Pilih tahun ajaran aktif untuk
            menambah atau mengubah santri.
          </div>
        </div>
      )}

      <div className="stat-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))' }}>
        <div className="stat-card">
          <div className="stat-top">
            <span className="stat-label">Total Santri</span>
            <span className="stat-ic"><UsersRound size={17} /></span>
          </div>
          <div className="stat-value">{dataSantri.length}</div>
          <div className="stat-foot">Terdaftar di T.A. {tahun.nama}</div>
        </div>
        <div className="stat-card">
          <div className="stat-top">
            <span className="stat-label">Aktif</span>
            <span className="stat-ic"><span style={{ width: 9, height: 9, borderRadius: 99, background: '#2c8767' }} /></span>
          </div>
          <div className="stat-value">{hitungStatus('aktif')}</div>
          <div className="stat-foot">Ikut ranking dan rekap</div>
        </div>
        <div className="stat-card">
          <div className="stat-top">
            <span className="stat-label">Lulus / Alumni</span>
            <span className="stat-ic blue"><span style={{ width: 9, height: 9, borderRadius: 99, background: '#4a82b8' }} /></span>
          </div>
          <div className="stat-value">{hitungStatus('lulus')}</div>
          <div className="stat-foot">Tidak ikut ranking</div>
        </div>
        <div className="stat-card">
          <div className="stat-top">
            <span className="stat-label">Keluar / Pindah</span>
            <span className="stat-ic red"><span style={{ width: 9, height: 9, borderRadius: 99, background: '#bd5a52' }} /></span>
          </div>
          <div className="stat-value">{hitungStatus('keluar') + hitungStatus('pindah')}</div>
          <div className="stat-foot">Tidak dihitung di rekap aktif</div>
        </div>
      </div>

      <div className="card card-pad">
        <div className="filter-bar">
          <div className="search-wrap">
            <Search size={16} />
            <input className="input" placeholder="Cari nama atau NIS…" value={cari} onChange={(e) => setCari(e.target.value)} aria-label="Cari santri" />
          </div>
          <select className="select" value={tahun.id} onChange={(e) => { setTahunId(e.target.value); setFilterKelas(''); }} aria-label="Pilih tahun ajaran">
            {tahunOptions.map((y) => (
              <option key={y.id} value={y.id}>
                T.A. {y.nama} {y.status === 'aktif' ? '(aktif)' : '(ditutup)'}
              </option>
            ))}
          </select>
          <select className="select" value={filterKelas} onChange={(e) => setFilterKelas(e.target.value)} aria-label="Filter kelas">
            <option value="">Semua kelas</option>
            {kelasTahun.map((k) => (
              <option key={k.id} value={k.id}>
                Kelas {k.nama}
              </option>
            ))}
          </select>
          <select className="select" value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)} aria-label="Filter status">
            <option value="">Semua status</option>
            {Object.entries(STATUS_LABEL).map(([val, label]) => (
              <option key={val} value={val}>
                {label}
              </option>
            ))}
          </select>
          <div className="flex" style={{ marginLeft: 'auto' }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => ekspor('xlsx')} title="Ekspor semua santri tahun terpilih ke Excel">
              <FileSpreadsheet size={14} /> Excel
            </button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => ekspor('csv')} title="Ekspor semua santri tahun terpilih ke CSV">
              <FileDown size={14} /> CSV
            </button>
          </div>
        </div>

        {tersaring.length === 0 ? (
          <EmptyState
            icon={<UsersRound size={22} />}
            title={dataSantri.length === 0 ? 'Belum ada santri di tahun ajaran ini' : 'Tidak ada santri yang cocok'}
            text={
              dataSantri.length === 0
                ? isAdmin && bisaUbah
                  ? 'Tambahkan santri satu per satu atau impor dari file Excel/CSV menggunakan template.'
                  : 'Belum ada data santri yang terdaftar pada tahun ajaran ini.'
                : 'Ubah kata kunci pencarian atau filter kelas dan status.'
            }
            action={
              dataSantri.length === 0 && isAdmin && bisaUbah ? (
                <button type="button" className="btn btn-primary" onClick={bukaTambah}>
                  <Plus size={15} /> Tambah Santri Pertama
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
                  <th>Kelas</th>
                  <th>Status</th>
                  <th style={{ width: 150 }}>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {tersaring.map(({ santri, kelas }) => (
                  <tr key={santri.id}>
                    <td>
                      <div className="cell-person">
                        <Avatar nama={santri.nama} gold={santri.status === 'lulus'} />
                        <div>
                          <span className="strong">{santri.nama}</span>
                          <span className="sub">NIS {santri.nis}</span>
                        </div>
                      </div>
                    </td>
                    <td>{kelas ? `Kelas ${kelas.nama}` : <span className="muted">—</span>}</td>
                    <td>
                      <StatusBadge status={santri.status} />
                    </td>
                    <td>
                      <div className="table-actions">
                        <button type="button" className="btn btn-ghost btn-icon btn-sm" title="Riwayat status" aria-label={`Riwayat status ${santri.nama}`} onClick={() => setRiwayatTarget(santri)}>
                          <History size={15} />
                        </button>
                        {isAdmin && bisaUbah && (
                          <>
                            <button type="button" className="btn btn-secondary btn-sm" onClick={() => bukaEdit(santri, kelas?.id)}>
                              <Pencil size={13} /> Edit
                            </button>
                            <button
                              type="button"
                              className="btn btn-danger btn-icon btn-sm"
                              title="Hapus santri"
                              aria-label={`Hapus ${santri.nama}`}
                              onClick={() => { setHapusTarget(santri); setAlasanHapus(''); setHapusError(null); }}
                            >
                              <Trash2 size={14} />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="flex-between mt-3">
          <span className="hint">
            Menampilkan {tersaring.length} dari {dataSantri.length} santri. Santri berstatus lulus, keluar, atau pindah tetap
            tersimpan sebagai riwayat, tetapi tidak ikut ranking dan rekap aktif.
          </span>
        </div>
      </div>

      {/* Form tambah / edit */}
      <Modal
        open={formOpen && form !== null}
        onClose={() => { if (!menyimpan) setFormOpen(false); }}
        title={form?.id ? 'Edit Data Santri' : 'Tambah Santri'}
        subtitle={form?.id ? 'Perubahan langsung diterapkan dan tercatat di riwayat serta audit.' : `Santri baru akan didaftarkan di tahun ajaran ${tahun.nama}.`}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setFormOpen(false)} disabled={menyimpan}>
              Batal
            </button>
            <button type="button" className="btn btn-primary" onClick={() => void simpanSantri()} disabled={menyimpan}>
              {menyimpan ? <span className="loader" /> : null}
              {menyimpan ? 'Menyimpan…' : 'Simpan Santri'}
            </button>
          </>
        }
      >
        {form && (
          <>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="s-nis">NIS <span className="req">*</span></label>
                <input id="s-nis" className="input" placeholder="Contoh: 2026009" value={form.nis} onChange={(e) => setForm({ ...form, nis: e.target.value })} disabled={menyimpan} />
                <span className="hint">Unik, tidak boleh sama dengan santri lain (termasuk arsip).</span>
              </div>
              <div className="field">
                <label htmlFor="s-nama">Nama lengkap <span className="req">*</span></label>
                <input id="s-nama" className="input" placeholder="Nama santri" value={form.nama} onChange={(e) => setForm({ ...form, nama: e.target.value })} disabled={menyimpan} />
              </div>
              <div className="field">
                <label htmlFor="s-kelas">Kelas <span className="req">*</span></label>
                <select id="s-kelas" className="select" value={form.class_id} onChange={(e) => setForm({ ...form, class_id: e.target.value })} disabled={menyimpan}>
                  {kelasTahun.map((k) => (
                    <option key={k.id} value={k.id}>
                      Kelas {k.nama}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="s-status">Status <span className="req">*</span></label>
                <select id="s-status" className="select" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as SantriStatus })} disabled={menyimpan}>
                  {Object.entries(STATUS_LABEL).map(([val, label]) => (
                    <option key={val} value={val}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field span-2">
                <label htmlFor="s-catatan">
                  Catatan {form.id && form.status_awal !== form.status ? <span className="req">* wajib saat status berubah</span> : <span className="muted">(opsional)</span>}
                </label>
                <textarea
                  id="s-catatan"
                  className="textarea"
                  style={{ minHeight: 76 }}
                  placeholder={form.id && form.status_awal !== form.status ? 'Contoh: Santri menyelesaikan pendidikan dan diwisuda pada bulan ini.' : 'Catatan tambahan bila perlu.'}
                  value={form.catatan}
                  onChange={(e) => setForm({ ...form, catatan: e.target.value })}
                  disabled={menyimpan}
                />
                {form.id && form.status_awal !== form.status && (
                  <span className="hint">
                    Status akan berubah dari <strong>{STATUS_LABEL[form.status_awal ?? 'aktif']}</strong> menjadi{' '}
                    <strong>{STATUS_LABEL[form.status]}</strong>. Perubahan dicatat di riwayat status (siapa, kapan, dari, ke, catatan).
                  </span>
                )}
              </div>
            </div>
            {formError && <div className="form-error">{formError}</div>}
          </>
        )}
      </Modal>

      {/* Hapus */}
      <Modal
        open={hapusTarget !== null}
        onClose={() => { if (!menghapus) setHapusTarget(null); }}
        title="Hapus data santri?"
        subtitle={hapusTarget ? `${hapusTarget.nama} · NIS ${hapusTarget.nis}` : undefined}
        size="narrow"
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setHapusTarget(null)} disabled={menghapus}>
              Batal
            </button>
            <button type="button" className="btn btn-danger-solid" onClick={() => void konfirmasiHapus()} disabled={menghapus}>
              {menghapus ? <span className="loader" /> : <Trash2 size={15} />}
              {menghapus ? 'Menghapus…' : 'Hapus Santri'}
            </button>
          </>
        }
      >
        <div className="alert alert-danger">
          <Info size={17} />
          <div>
            Santri akan dihapus dari daftar (soft delete), tidak lagi masuk ranking dan rekap aktif. Nilai dan riwayat yang sudah
            ada tetap tersimpan untuk audit. NIS tetap dianggap terpakai.
          </div>
        </div>
        <div className="field">
          <label htmlFor="alasan-hapus">Alasan penghapusan <span className="req">*</span></label>
          <textarea id="alasan-hapus" className="textarea" placeholder="Contoh: Data duplikat hasil input ganda." value={alasanHapus} onChange={(e) => setAlasanHapus(e.target.value)} disabled={menghapus} />
        </div>
        {hapusError && <div className="form-error">{hapusError}</div>}
      </Modal>

      {/* Riwayat status */}
      <Modal
        open={riwayatTarget !== null}
        onClose={() => setRiwayatTarget(null)}
        title="Riwayat Status Santri"
        subtitle={riwayatTarget ? `${riwayatTarget.nama} · NIS ${riwayatTarget.nis}` : undefined}
        footer={
          <button type="button" className="btn btn-primary" onClick={() => setRiwayatTarget(null)}>
            Tutup
          </button>
        }
      >
        {riwayatTarget && (
          <>
            <dl className="kv">
              <InfoRow label="Status saat ini">
                <StatusBadge status={riwayatTarget.status} />
              </InfoRow>
              <InfoRow label="Kelas terpilih">
                {dataSantri.find((d) => d.santri.id === riwayatTarget.id)?.kelas?.nama
                  ? `Kelas ${dataSantri.find((d) => d.santri.id === riwayatTarget.id)?.kelas?.nama}`
                  : '—'}
              </InfoRow>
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

      {/* Impor */}
      <Modal
        open={importOpen}
        onClose={() => { if (!mengimpor) setImportOpen(false); }}
        title="Impor Data Santri"
        subtitle={tahunAktif ? `Tahun ajaran aktif: ${tahunAktif.nama}` : undefined}
        size="wide"
        footer={
          importResult ? (
            <button type="button" className="btn btn-primary" onClick={() => setImportOpen(false)}>
              Selesai
            </button>
          ) : (
            <>
              <button type="button" className="btn btn-secondary" onClick={() => setImportOpen(false)} disabled={mengimpor}>
                Batal
              </button>
              <button type="button" className="btn btn-primary" onClick={() => void jalankanImport()} disabled={!preview || preview.validCount === 0 || mengimpor}>
                {mengimpor ? <span className="loader" /> : <Upload size={15} />}
                {mengimpor ? 'Mengimpor…' : `Impor ${preview?.validCount ?? 0} Santri Valid`}
              </button>
            </>
          )
        }
      >
        {importResult ? (
          <>
            <div className="alert alert-info">
              <ShieldCheck size={17} />
              <div>
                <strong>Impor selesai.</strong> {importResult.berhasil} santri berhasil ditambahkan
                {importResult.gagal.length > 0 ? `, ${importResult.gagal.length} baris gagal dan dilewati` : ' dan semua baris valid berhasil masuk'}.
              </div>
            </div>
            {importResult.gagal.length > 0 && (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Baris</th>
                      <th>NIS</th>
                      <th>Alasan</th>
                    </tr>
                  </thead>
                  <tbody>
                    {importResult.gagal.map((g, i) => (
                      <tr key={`${g.baris}-${i}`}>
                        <td>{g.baris}</td>
                        <td>{g.nis || '—'}</td>
                        <td>{g.alasan}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="hint">Data yang berhasil diimpor sudah masuk ke daftar santri, enrollment, riwayat status, dan audit log.</p>
          </>
        ) : (
          <>
            <div className="grid-2" style={{ gap: 12 }}>
              <div className="mini-item" style={{ alignItems: 'flex-start', flexWrap: 'wrap' }}>
                <span className="stat-ic" style={{ width: 35, height: 35, flexBasis: 35 }}><FileSpreadsheet size={16} /></span>
                <div style={{ flex: 1, minWidth: 150 }}>
                  <strong style={{ fontSize: 13 }}>1. Unduh template</strong>
                  <p className="hint">Kolom: NIS, Nama, Kelas, Status. Contoh kelas: 7A. Status: aktif, lulus, keluar, pindah.</p>
                </div>
                <div className="flex" style={{ width: '100%' }}>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => unduhTemplateSantri('xlsx')}>
                    <Download size={14} /> Template Excel
                  </button>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => unduhTemplateSantri('csv')}>
                    <Download size={14} /> Template CSV
                  </button>
                </div>
              </div>
              <div className="mini-item" style={{ alignItems: 'flex-start' }}>
                <span className="stat-ic gold" style={{ width: 35, height: 35, flexBasis: 35 }}><Info size={16} /></span>
                <div>
                  <strong style={{ fontSize: 13 }}>Aturan validasi</strong>
                  <p className="hint">
                    NIS dinormalisasi ke huruf besar. NIS dobel di file atau yang sudah terdaftar ditolak. Kelas harus sudah ada di
                    tahun ajaran aktif. Baris tidak valid tidak diimpor; baris valid tetap masuk.
                  </p>
                </div>
              </div>
            </div>

            <div>
              <div className="field-label mb-2">2. Pilih file untuk diperiksa</div>
              <label className="dropzone" style={{ display: 'block', cursor: 'pointer' }}>
                <input
                  ref={fileRef}
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={(e) => void pilihFile(e.target.files?.[0])}
                  disabled={membacaFile || mengimpor}
                />
                <span className="ic">{membacaFile ? <span className="loader" /> : <Upload size={19} />}</span>
                <strong>{membacaFile ? 'Membaca file…' : namaFile ? `File terpilih: ${namaFile}` : 'Klik untuk memilih file Excel atau CSV'}</strong>
                <span>Pratinjau dan pengecekan duplikat dilakukan sebelum data disimpan.</span>
              </label>
            </div>

            {importError && <div className="form-error">{importError}</div>}

            {preview && (
              <>
                <div className="import-summary">
                  <Badge tone="green">{preview.validCount} baris valid</Badge>
                  <Badge tone={preview.invalidCount ? 'red' : 'gray'}>{preview.invalidCount} baris bermasalah</Badge>
                  <Badge tone="blue">{preview.rows.length} total baris data</Badge>
                </div>
                <div className="preview-scroll">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Baris</th>
                        <th>NIS</th>
                        <th>Nama</th>
                        <th>Kelas</th>
                        <th>Status</th>
                        <th>Keterangan</th>
                      </tr>
                    </thead>
                    <tbody>
                      {preview.rows.map((r) => (
                        <tr key={r.baris} className={r.valid ? 'row-ok' : 'row-bad'}>
                          <td>{r.baris}</td>
                          <td className="strong">{r.nis || '—'}</td>
                          <td>{r.nama || '—'}</td>
                          <td>{r.kelas || '—'}</td>
                          <td>{r.status}</td>
                          <td>
                            {r.valid ? <Badge tone="green">Siap diimpor</Badge> : <span className="error-text">{r.alasan.join('; ')}</span>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="hint">
                  Hanya {preview.validCount} baris valid yang akan dikirim. Perbaiki baris bermasalah di file lalu pilih ulang file
                  bila ingin mengimpor semuanya.
                </p>
              </>
            )}
          </>
        )}
      </Modal>
    </>
  );
}
